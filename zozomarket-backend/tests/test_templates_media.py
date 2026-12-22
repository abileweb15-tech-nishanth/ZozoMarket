from pathlib import Path

from app.core.config import settings

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64


async def test_template_crud_render_and_preview(client):
    created = await client.post(
        "/api/v1/templates",
        json={
            "name": "Monthly Roundup",
            "category": "Newsletter",
            "subject": "News for {{first_name}}",
            "preheader": "Top stories",
            "design": [
                {"type": "heading", "text": "Hi {{first_name}}"},
                {"type": "columns", "text": "Left|Right"},
            ],
        },
    )
    assert created.status_code == 201
    tpl = created.json()["data"]
    assert "Left" in tpl["html"] and "Right" in tpl["html"]

    preview = await client.post(
        f"/api/v1/templates/{tpl['id']}/preview", json={"variables": {"first_name": "Zoe"}}
    )
    data = preview.json()["data"]
    assert "Hi Zoe" in data["html"] and "Top stories" in data["html"]
    assert "Hi Zoe" in data["text"]

    raw = await client.get(f"/api/v1/templates/{tpl['id']}/preview.html")
    assert raw.headers["content-type"].startswith("text/html")
    assert "sandbox" in raw.headers["content-security-policy"]

    dup = (await client.post(f"/api/v1/templates/{tpl['id']}/duplicate")).json()["data"]
    assert dup["name"] == "Monthly Roundup (copy)"

    cats = (await client.get("/api/v1/templates/categories")).json()["data"]
    assert cats == [{"name": "Newsletter", "count": 2}]

    upd = await client.patch(
        f"/api/v1/templates/{tpl['id']}", json={"design": [{"type": "paragraph", "text": "New"}]}
    )
    assert "New" in upd.json()["data"]["html"] and "Left" not in upd.json()["data"]["html"]

    listed = await client.get("/api/v1/templates", params={"category": "Newsletter"})
    assert listed.json()["total"] == 2
    assert (await client.delete(f"/api/v1/templates/{tpl['id']}")).status_code == 200


async def test_html_template_stays_html_on_a_new_campaign(client):
    custom = "<html><body><h1>Code template</h1></body></html>"
    created = await client.post(
        "/api/v1/templates",
        json={"name": "Code note", "html": custom, "design": []},
    )
    assert created.status_code == 201, created.text
    tpl = created.json()["data"]
    assert tpl["design"] == []
    assert "Code template" in tpl["html"]

    campaign = await client.post(
        "/api/v1/campaigns",
        json={"name": "From code", "templateId": tpl["id"], "html": custom, "design": []},
    )
    assert campaign.status_code == 201, campaign.text
    body = campaign.json()["data"]
    assert body["design"] == []
    assert "Code template" in body["html"]


async def test_updated_html_is_what_the_preview_shows(client):
    created = await client.post(
        "/api/v1/templates",
        json={
            "name": "Studio note",
            "design": [{"type": "heading", "text": "Original heading"}],
        },
    )
    assert created.status_code == 201, created.text
    tpl = created.json()["data"]
    assert "Original heading" in tpl["html"]

    edited = "<html><body><h1>Edited heading</h1></body></html>"
    patched = await client.patch(
        f"/api/v1/templates/{tpl['id']}",
        json={"html": edited, "design": []},
    )
    assert patched.status_code == 200, patched.text
    saved = patched.json()["data"]
    assert saved["design"] == []
    assert "Edited heading" in saved["html"]
    assert "Original heading" not in saved["html"]

    raw = await client.get(f"/api/v1/templates/{tpl['id']}/preview.html")
    assert raw.status_code == 200
    assert "Edited heading" in raw.text
    assert "Original heading" not in raw.text

    renamed = await client.patch(
        f"/api/v1/templates/{tpl['id']}", json={"name": "Studio note revised"}
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["data"]["name"] == "Studio note revised"
    assert "Edited heading" in renamed.json()["data"]["html"]
    again = await client.get(f"/api/v1/templates/{tpl['id']}/preview.html")
    assert "Edited heading" in again.text
    assert "Original heading" not in again.text


async def test_render_endpoint_validates_blocks(client):
    bad = await client.post("/api/v1/templates/render", json={"design": [{"type": "iframe"}]})
    assert bad.status_code == 422
    ok = await client.post(
        "/api/v1/templates/render", json={"design": [{"type": "spacer", "padding": 40}]}
    )
    assert "height:40px" in ok.json()["data"]["html"]


async def test_media_upload_rename_delete(client):
    resp = await client.post(
        "/api/v1/media", files=[("files", ("../../hero image.PNG", PNG, "image/png"))]
    )
    assert resp.status_code == 201, resp.text
    asset = resp.json()["data"][0]
    assert asset["name"] == "hero image.PNG"  # path traversal stripped
    assert asset["type"] == "Image" and asset["size"] == "72 B"
    assert asset["src"].startswith("http://testserver/media/")

    stored = Path(settings.MEDIA_ROOT) / asset["src"].split("/media/", 1)[1]
    assert stored.read_bytes() == PNG

    served = await client.get(asset["src"].removeprefix("http://testserver"))
    assert served.status_code == 200 and served.content == PNG

    renamed = await client.patch(f"/api/v1/media/{asset['id']}", json={"name": "banner"})
    assert renamed.json()["data"]["name"] == "banner.PNG"

    usage = (await client.get("/api/v1/media/usage")).json()["data"]
    assert usage["totalAssets"] == 1 and usage["byType"] == {"Image": 1}

    assert (await client.delete(f"/api/v1/media/{asset['id']}")).status_code == 200
    assert not stored.exists()


async def test_media_rejects_bad_files(client):
    svg = await client.post(
        "/api/v1/media", files=[("files", ("x.svg", b"<svg onload=alert(1)>", "image/svg+xml"))]
    )
    assert svg.status_code == 400 and svg.json()["code"] == "unsupported_media_type"

    spoofed = await client.post(
        "/api/v1/media", files=[("files", ("x.png", b"<html>not a png", "image/png"))]
    )
    assert spoofed.status_code == 400

    big = await client.post(
        "/api/v1/media", files=[("files", ("big.png", PNG + b"\x00" * (1024 * 1024), "image/png"))]
    )
    assert big.status_code == 413
    assert (await client.get("/api/v1/media")).json()["total"] == 0
    leftovers = [p for p in Path(settings.MEDIA_ROOT).rglob("*") if p.is_file()]
    assert leftovers == []


async def test_global_block_and_column_styles_render_in_html(client):
    created = await client.post(
        "/api/v1/templates",
        json={
            "name": "Styled Columns Template",
            "category": "Newsletter",
            "subject": "Styled update",
            "globalStyle": {
                "outerBg": "#eef2ff",
                "contentBg": "#ffffff",
                "contentWidth": 640,
                "fontFamily": "Georgia,serif",
                "fontSize": 16,
                "lineHeight": 1.6,
                "textColor": "#111827",
                "headingColor": "#1e1b4b",
                "linkColor": "#4f46e5",
                "buttonBg": "#0f766e",
                "buttonRadius": 12,
                "contentPadding": 16,
                "cardRadius": 12,
            },
            "design": [
                {
                    "type": "heading",
                    "text": "Hero Title",
                    "headingLevel": "h1",
                    "paddingTop": 24,
                    "paddingRight": 20,
                    "paddingBottom": 8,
                    "paddingLeft": 20,
                    "letterSpacing": 0.5,
                    "bgTransparent": True,
                },
                {
                    "type": "divider",
                    "color": "#cbd5e1",
                    "dividerStyle": "dashed",
                    "dividerThickness": 2,
                    "dividerWidth": 80,
                },
                {
                    "type": "image",
                    "image": "https://example.com/banner.png",
                    "text": "Banner",
                    "link": "https://example.com/offer",
                    "imageRadius": 16,
                },
                {
                    "type": "columns",
                    "columnLayout": "40-60",
                    "columnGap": 20,
                    "columnStyles": [
                        {
                            "bg": "#f8fafc",
                            "padding": 14,
                            "borderWidth": 1,
                            "borderStyle": "solid",
                            "borderColor": "#e2e8f0",
                            "borderRadius": 10,
                            "verticalAlign": "middle",
                        },
                        {
                            "bgTransparent": True,
                            "padding": 10,
                            "verticalAlign": "bottom",
                        },
                    ],
                    "columns": [
                        [{"type": "paragraph", "text": "Left col", "bgTransparent": True}],
                        [{"type": "button", "text": "Go", "link": "https://example.com"}],
                    ],
                },
            ],
        },
    )
    assert created.status_code == 201, created.text
    html = created.json()["data"]["html"]
    assert "<h1" in html and "Hero Title" in html
    assert "padding:24px 20px 8px 20px;" in html
    assert "background-color:transparent;" in html
    assert "border-top:2px dashed #cbd5e1;width:80%;" in html
    assert "border-radius:16px;" in html and 'href="https://example.com/offer"' in html
    assert 'valign="middle"' in html and "background-color:#f8fafc;padding:14px;border:1px solid #e2e8f0;border-radius:10px;" in html
    assert 'valign="bottom"' in html


async def test_template_send_test_supports_visual_and_custom_html(client, outbox):
    # Custom HTML-only template (design=[])
    html_tpl = await client.post(
        "/api/v1/templates",
        json={
            "name": "Custom HTML Alert",
            "category": "Announcement",
            "subject": "Hello {{first_name}}",
            "design": [],
            "html": "<html><body><h1>Hi {{first_name}}</h1><p>Custom HTML body</p></body></html>",
        },
    )
    assert html_tpl.status_code == 201, html_tpl.text
    tid = html_tpl.json()["data"]["id"]

    res = await client.post(
        f"/api/v1/templates/{tid}/test",
        json={"emails": ["qa@example.com"]},
    )
    assert res.status_code == 200, res.text
    assert res.json()["data"]["affected"] == 1
    assert len(outbox.outbox) == 1
    assert outbox.outbox[0].to == "qa@example.com"
    assert outbox.outbox[0].subject == "[Test] Hello Alex"
    assert "Custom HTML body" in outbox.outbox[0].html
