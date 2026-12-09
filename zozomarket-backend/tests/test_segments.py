from tests.conftest import make_contact

BASE = "/api/v1/segments"


async def test_segment_lifecycle_and_counts(client):
    # Create test contacts with different tags and statuses
    await make_contact(
        client, "alice@example.com", name="Alice", tags=["VIP", "Newsletter"], status="Subscribed"
    )
    await make_contact(
        client, "bob@example.com", name="Bob", tags=["Newsletter"], status="Subscribed"
    )
    await make_contact(
        client, "carol@example.com", name="Carol", tags=["VIP"], status="Unsubscribed"
    )

    # Preview count for VIP + Subscribed
    prev = await client.post(f"{BASE}/preview", json={"tags": ["VIP"], "status": "Subscribed"})
    assert prev.status_code == 200
    assert prev.json()["data"]["count"] == 1

    # Preview count for any Newsletter
    prev_nl = await client.post(f"{BASE}/preview", json={"tags": ["Newsletter"]})
    assert prev_nl.status_code == 200
    assert prev_nl.json()["data"]["count"] == 2

    # Create segment "VIP Active"
    created = await client.post(
        BASE,
        json={
            "name": "VIP Active",
            "description": "Subscribed VIP contacts",
            "tags": ["VIP"],
            "status": "Subscribed",
            "match_type": "any",
        },
    )
    assert created.status_code == 201
    seg_data = created.json()["data"]
    assert seg_data["name"] == "VIP Active"
    assert seg_data["contactCount"] == 1
    seg_id = seg_data["id"]

    # Prevent duplicate segment name
    dup = await client.post(BASE, json={"name": "VIP Active"})
    assert dup.status_code == 409

    # List segments
    segments_list = (await client.get(BASE)).json()["data"]
    assert len(segments_list) == 1
    assert segments_list[0]["id"] == seg_id
    assert segments_list[0]["contactCount"] == 1

    # List contacts in segment
    contacts_in_seg = (await client.get(f"{BASE}/{seg_id}/contacts")).json()
    assert contacts_in_seg["total"] == 1
    assert contacts_in_seg["data"][0]["name"] == "Alice"

    # Update segment
    updated = await client.patch(
        f"{BASE}/{seg_id}",
        json={"name": "All Newsletter", "tags": ["Newsletter"], "status": None},
    )
    assert updated.status_code == 200
    assert updated.json()["data"]["name"] == "All Newsletter"
    assert updated.json()["data"]["contactCount"] == 2

    # Delete segment
    deleted = await client.delete(f"{BASE}/{seg_id}")
    assert deleted.status_code == 200
    assert (await client.get(f"{BASE}/{seg_id}")).status_code == 404


async def test_segment_csv_and_form_source_and_status_clearing(client):
    csv_bytes = b"email,name,status\ncsv1@example.com,Csv One,Subscribed\ncsv2@example.com,Csv Two,Pending\n"
    imported = await client.post(
        "/api/v1/contacts/import",
        files={"file": ("contacts.csv", csv_bytes, "text/csv")},
    )
    assert imported.status_code == 200
    assert imported.json()["data"]["created"] == 2

    await make_contact(
        client, "formuser@example.com", name="Form User", source="Embedded Form", status="Subscribed"
    )
    await make_contact(
        client, "manual@example.com", name="Manual User", source="Manual", status="Subscribed"
    )

    # UI sends source="CSV" while import stores "CSV Import"
    csv_preview = await client.post(f"{BASE}/preview", json={"source": "CSV"})
    assert csv_preview.status_code == 200
    assert csv_preview.json()["data"]["count"] == 2

    # Combined CSV + Pending status filter
    csv_pending = await client.post(
        f"{BASE}/preview", json={"source": "CSV", "status": "Pending"}
    )
    assert csv_pending.status_code == 200
    assert csv_pending.json()["data"]["count"] == 1

    # UI sends source="Form" while forms store "Embedded Form" / "Signup Form"
    form_preview = await client.post(f"{BASE}/preview", json={"source": "Form"})
    assert form_preview.status_code == 200
    assert form_preview.json()["data"]["count"] == 1

    seg = (
        await client.post(
            BASE,
            json={"name": "CSV Pending", "source": "CSV", "status": "Pending"},
        )
    ).json()["data"]
    assert seg["contactCount"] == 1

    # Clearing status and source back to null ("All statuses" / "All sources") must persist
    cleared = (
        await client.patch(
            f"{BASE}/{seg['id']}",
            json={"status": None, "source": None},
        )
    ).json()["data"]
    assert cleared["status"] is None
    assert cleared["source"] is None
    assert cleared["contactCount"] == 4
