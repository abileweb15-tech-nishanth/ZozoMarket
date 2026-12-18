PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


async def test_workspace_starts_empty_and_saves(client):
    loaded = await client.get("/api/v1/workspace")
    assert loaded.status_code == 200, loaded.text
    data = loaded.json()["data"]
    assert data["name"] == "Test Workspace"
    assert data["ownerEmail"] == "test@example.com"
    assert data["website"] is None
    assert data["logoUrl"] is None
    assert data["trackOpens"] is True

    saved = await client.patch(
        "/api/v1/workspace",
        json={
            "name": "North Studio",
            "website": "https://north.example",
            "timezone": "Asia/Kolkata",
            "mailingAddress": "12 Market St",
            "fromEmail": "hello@north.example",
            "trackClicks": False,
        },
    )
    assert saved.status_code == 200, saved.text
    body = saved.json()["data"]
    assert body["name"] == "North Studio"
    assert body["timezone"] == "Asia/Kolkata"
    assert body["trackClicks"] is False

    again = await client.get("/api/v1/workspace")
    assert again.json()["data"]["mailingAddress"] == "12 Market St"


async def test_logo_is_stored_as_a_file(client):
    uploaded = await client.post(
        "/api/v1/workspace/logo", files={"file": ("logo.png", PNG, "image/png")}
    )
    assert uploaded.status_code == 200, uploaded.text
    url = uploaded.json()["data"]["logoUrl"]
    assert "/media/" in url
    fetched = await client.get(url)
    assert fetched.status_code == 200
    assert fetched.content.startswith(b"\x89PNG")


async def test_aws_settings_save_mask_and_cache(client, monkeypatch):
    from app.services.aws_credentials import (
        decrypt_credential,
        encrypt_credential,
        get_aws_credentials,
    )
    from app.services.aws_provisioner import ProvisioningResult

    monkeypatch.setattr(
        "app.services.workspace_service.provision_aws_infrastructure",
        lambda access_key, secret_key, region, **kw: ProvisioningResult(
            configuration_set="zozomarket-tracking",
            sqs_queue_url=f"https://sqs.{region}.amazonaws.com/123456789012/zozomarket-ses-events-queue",
            s3_bucket_name=(
                f"zozomarket-media-123456789012-{region}"
                if kw.get("enable_s3_media", True)
                else ""
            ),
            warnings=[],
        ),
    )

    initial = await client.get("/api/v1/workspace")
    assert initial.status_code == 200
    data = initial.json()["data"]
    assert data["hasAwsAccessKey"] is False
    assert data["hasAwsSecretKey"] is False
    assert data["awsRegion"] == "us-east-1"
    assert data["awsEncryptionDisabled"] is False

    res = await client.patch(
        "/api/v1/workspace/aws",
        json={
            "awsAccessKeyId": "AKIAIOSFODNN7EXAMPLE",
            "awsSecretAccessKey": "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
            "awsRegion": "ap-southeast-2",
            "awsEncryptionDisabled": False,
        },
    )
    assert res.status_code == 200, res.text
    saved = res.json()["data"]
    assert saved["hasAwsAccessKey"] is True
    assert saved["hasAwsSecretKey"] is True
    assert saved["awsRegion"] == "ap-southeast-2"
    assert saved["awsEncryptionDisabled"] is False
    assert saved["sesConfigurationSet"] == "zozomarket-tracking"
    assert (
        saved["sqsQueueUrl"]
        == "https://sqs.ap-southeast-2.amazonaws.com/123456789012/zozomarket-ses-events-queue"
    )
    assert "AKIAIOSFODNN7EXAMPLE" not in res.text
    assert "wJalrXUtnFEMI" not in res.text

    creds = get_aws_credentials(saved["id"])
    assert creds is not None
    assert creds.access_key_id == "AKIAIOSFODNN7EXAMPLE"
    assert creds.secret_access_key == "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
    assert creds.region == "ap-southeast-2"
    assert creds.configuration_set == "zozomarket-tracking"
    assert (
        creds.sqs_queue_url
        == "https://sqs.ap-southeast-2.amazonaws.com/123456789012/zozomarket-ses-events-queue"
    )
    assert creds.from_email == "hello@example.com"

    # Updating only region keeps both keys intact
    region_only = await client.patch(
        "/api/v1/workspace/aws",
        json={"awsRegion": "eu-west-1"},
    )
    assert region_only.status_code == 200
    assert region_only.json()["data"]["hasAwsAccessKey"] is True
    assert region_only.json()["data"]["hasAwsSecretKey"] is True
    assert get_aws_credentials(saved["id"]).region == "eu-west-1"
    assert get_aws_credentials(saved["id"]).access_key_id == "AKIAIOSFODNN7EXAMPLE"

    # Encryption helper round-trips
    enc = encrypt_credential("my-secret", disable_encryption=False)
    assert enc.startswith("enc:v1:")
    assert decrypt_credential(enc) == "my-secret"

    plain = encrypt_credential("my-secret", disable_encryption=True)
    assert plain == "my-secret"
    assert decrypt_credential(plain) == "my-secret"


def test_provision_aws_infrastructure_idempotent(monkeypatch):
    from app.services.aws_provisioner import provision_aws_infrastructure

    calls: list[str] = []

    class FakeSqs:
        def create_queue(self, QueueName: str):
            calls.append(f"sqs.create_queue:{QueueName}")
            return {"QueueUrl": f"https://sqs.us-east-1.amazonaws.com/111/{QueueName}"}

        def get_queue_attributes(self, QueueUrl: str, AttributeNames: list[str]):
            return {"Attributes": {"QueueArn": "arn:aws:sqs:us-east-1:111:zozomarket-ses-events-queue"}}

        def set_queue_attributes(self, QueueUrl: str, Attributes: dict):
            calls.append("sqs.set_queue_attributes")

    class FakeSns:
        def create_topic(self, Name: str):
            calls.append(f"sns.create_topic:{Name}")
            return {"TopicArn": f"arn:aws:sns:us-east-1:111:{Name}"}

        def subscribe(self, **kwargs):
            calls.append("sns.subscribe")

    class FakeSes:
        def get_configuration_set(self, ConfigurationSetName: str):
            calls.append(f"ses.get_configuration_set:{ConfigurationSetName}")
            return {}

        def create_configuration_set_event_destination(self, **kwargs):
            calls.append(f"ses.dest:{kwargs['EventDestinationName']}")

    def fake_client(service: str, **kwargs):
        if service == "sts":
            return type("FakeSts", (), {"get_caller_identity": lambda self: {"Account": "111"}})()
        if service == "sqs":
            return FakeSqs()
        if service == "sns":
            return FakeSns()
        if service == "sesv2":
            return FakeSes()
        if service == "s3":
            return type(
                "FakeS3",
                (),
                {
                    "head_bucket": lambda self, **kw: {},
                    "put_public_access_block": lambda self, **kw: {},
                    "put_bucket_policy": lambda self, **kw: {},
                    "put_bucket_cors": lambda self, **kw: {},
                },
            )()
        raise AssertionError(service)

    monkeypatch.setattr("boto3.client", fake_client)
    res = provision_aws_infrastructure("AKIA...", "SECRET...", "us-east-1")
    assert res.configuration_set == "zozomarket-tracking"
    assert res.sqs_queue_url.endswith("/zozomarket-ses-events-queue")
    assert res.warnings == []
    assert "ses.dest:zozomarket-cloudwatch" in calls
    assert "ses.dest:zozomarket-sns" in calls


def test_provision_aws_infrastructure_least_privilege_sender(monkeypatch):
    from botocore.exceptions import ClientError

    from app.services.aws_provisioner import provision_aws_infrastructure

    class DeniedClient:
        def __getattr__(self, name: str):
            def _raise(**kwargs):
                raise ClientError(
                    {
                        "Error": {
                            "Code": "AccessDenied",
                            "Message": (
                                "User: arn:aws:iam::998882071456:user/zozomarket-ses-sender "
                                "is not authorized"
                            ),
                        }
                    },
                    name,
                )

            return _raise

    monkeypatch.setattr("boto3.client", lambda service, **kwargs: DeniedClient())
    res = provision_aws_infrastructure("AKIA...", "SECRET...", "ap-southeast-2")
    assert res.configuration_set == "zozomarket-tracking"
    assert (
        res.sqs_queue_url
        == "https://sqs.ap-southeast-2.amazonaws.com/998882071456/zozomarket-ses-events-queue"
    )
    assert res.s3_bucket_name == ""
    joined = " | ".join(res.warnings)
    assert "SQS queue" in joined
    assert "SNS topic" in joined
    assert "SES configuration set" in joined
    assert "S3 bucket" in joined
    assert "AccessDenied" in joined


def test_provision_aws_infrastructure_warns_when_bucket_missing_and_create_denied(monkeypatch):
    from botocore.exceptions import ClientError

    from app.services.aws_provisioner import provision_aws_infrastructure

    class S3MissingCreateDenied:
        def head_bucket(self, **kwargs):
            raise ClientError({"Error": {"Code": "404", "Message": "Not Found"}}, "HeadBucket")

        def create_bucket(self, **kwargs):
            raise ClientError(
                {"Error": {"Code": "AccessDenied", "Message": "Access Denied"}},
                "CreateBucket",
            )

    def fake_client(service: str, **kwargs):
        if service == "sts":
            return type("FakeSts", (), {"get_caller_identity": lambda self: {"Account": "998882071456"}})()
        if service == "s3":
            return S3MissingCreateDenied()
        raise ClientError({"Error": {"Code": "AccessDenied", "Message": "Access Denied"}}, service)

    monkeypatch.setattr("boto3.client", fake_client)
    res = provision_aws_infrastructure("AKIA...", "SECRET...", "ap-southeast-2", enable_s3_media=True)
    assert res.s3_bucket_name == ""
    assert any("S3 bucket" in w and "AccessDenied" in w for w in res.warnings)


def test_workspace_aws_prefix_and_legacy_vs_new_naming(monkeypatch):
    from app.services.aws_provisioner import (
        build_s3_bucket_name,
        build_workspace_aws_prefix,
        provision_aws_infrastructure,
        resolve_aws_resource_names,
    )

    # Legacy workspaces (None prefix) keep exact legacy names
    legacy = resolve_aws_resource_names(None)
    assert legacy.configuration_set == "zozomarket-tracking"
    assert legacy.dimension_value == "zozomarket"
    assert legacy.sns_topic_name == "zozomarket-ses-events"
    assert legacy.sqs_queue_name == "zozomarket-ses-events-queue"
    assert build_s3_bucket_name(legacy.s3_bucket_prefix, "123456789012", "ap-south-1") == (
        "zozomarket-media-123456789012-ap-south-1"
    )

    # New workspaces get sanitized zozomarket-<workspace-name> names
    prefix = build_workspace_aws_prefix("Acme Studio & Co.!")
    assert prefix == "zozomarket-acme-studio-co"
    scoped = resolve_aws_resource_names(prefix)
    assert scoped.configuration_set == "zozomarket-acme-studio-co-tracking"
    assert scoped.dimension_value == "zozomarket-acme-studio-co"
    assert scoped.sns_topic_name == "zozomarket-acme-studio-co-ses-events"
    assert scoped.sqs_queue_name == "zozomarket-acme-studio-co-ses-events-queue"
    bucket = build_s3_bucket_name(scoped.s3_bucket_prefix, "123456789012", "ap-southeast-2")
    assert len(bucket) <= 63
    assert bucket.startswith("zozomarket-acme-studio-co")
    assert bucket.endswith("-123456789012-ap-southeast-2")

    # Verify provision_aws_infrastructure passes workspace-scoped names to AWS SDK
    seen: dict[str, str] = {}

    class FakeSqs:
        def create_queue(self, QueueName: str):
            seen["sqs"] = QueueName
            return {"QueueUrl": f"https://sqs.us-east-1.amazonaws.com/111122223333/{QueueName}"}

        def get_queue_attributes(self, QueueUrl: str, AttributeNames: list[str]):
            return {"Attributes": {"QueueArn": f"arn:aws:sqs:us-east-1:111122223333:{seen['sqs']}"}}

        def set_queue_attributes(self, QueueUrl: str, Attributes: dict):
            return {}

    class FakeSns:
        def create_topic(self, Name: str):
            seen["sns"] = Name
            return {"TopicArn": f"arn:aws:sns:us-east-1:111122223333:{Name}"}

        def subscribe(self, **kwargs):
            return {}

    class FakeSes:
        def get_configuration_set(self, ConfigurationSetName: str):
            seen["ses_cs"] = ConfigurationSetName
            return {}

        def create_configuration_set_event_destination(self, **kwargs):
            dest = kwargs["EventDestination"]
            if "CloudWatchDestination" in dest:
                seen["cw_dim"] = dest["CloudWatchDestination"]["DimensionConfigurations"][0][
                    "DefaultDimensionValue"
                ]
            return {}

    class FakeS3:
        def head_bucket(self, Bucket: str):
            seen["s3"] = Bucket
            return {}

        def put_public_access_block(self, **kwargs):
            return {}

        def put_bucket_policy(self, **kwargs):
            return {}

        def put_bucket_cors(self, **kwargs):
            return {}

    def fake_client(service: str, **kwargs):
        if service == "sts":
            return type("FakeSts", (), {"get_caller_identity": lambda self: {"Account": "111122223333"}})()
        return {"sqs": FakeSqs(), "sns": FakeSns(), "sesv2": FakeSes(), "s3": FakeS3()}[service]

    monkeypatch.setattr("boto3.client", fake_client)
    res = provision_aws_infrastructure(
        "AKIA...", "SECRET...", "us-east-1", enable_s3_media=True, resource_prefix=prefix
    )
    assert seen["sqs"] == "zozomarket-acme-studio-co-ses-events-queue"
    assert seen["sns"] == "zozomarket-acme-studio-co-ses-events"
    assert seen["ses_cs"] == "zozomarket-acme-studio-co-tracking"
    assert seen["cw_dim"] == "zozomarket-acme-studio-co"
    assert res.configuration_set == "zozomarket-acme-studio-co-tracking"
    assert res.sqs_queue_url.endswith("/zozomarket-acme-studio-co-ses-events-queue")
    assert res.s3_bucket_name == seen["s3"]


async def test_new_signup_gets_workspace_prefix_while_existing_stays_legacy(client, session):
    from app.models.account import Workspace
    from app.services.aws_credentials import credentials_from_workspace

    # New signup (fixture `client`) automatically has aws_resource_prefix populated
    ws_data = (await client.get("/api/v1/workspace")).json()["data"]
    assert ws_data["awsResourcePrefix"] == "zozomarket-test-workspace"
    assert ws_data["sesCloudwatchDimensionValue"] == "zozomarket-test-workspace"

    # Simulate an existing legacy workspace with aws_resource_prefix = None
    ws_row = await session.get(Workspace, ws_data["id"])
    assert ws_row is not None
    ws_row.aws_resource_prefix = None
    ws_row.aws_access_key_id = "AKIA_LEGACY"
    ws_row.aws_secret_access_key = "SECRET_LEGACY"
    await session.commit()

    legacy_creds = credentials_from_workspace(ws_row)
    assert legacy_creds is not None
    assert legacy_creds.configuration_set == "zozomarket-tracking"
    assert legacy_creds.cloudwatch_dimension_value == "zozomarket"

    ws_legacy = (await client.get("/api/v1/workspace")).json()["data"]
    assert ws_legacy["awsResourcePrefix"] is None
    assert ws_legacy["sesCloudwatchDimensionValue"] == "zozomarket"
