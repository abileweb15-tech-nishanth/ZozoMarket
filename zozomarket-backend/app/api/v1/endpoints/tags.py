from fastapi import APIRouter, status

from app.api.deps import DbSession
from app.schemas.common import ApiResponse, SuccessResponse
from app.schemas.contact import TagCreate, TagRead, TagUpdate
from app.services import contact_service

router = APIRouter(prefix="/tags", tags=["Tags"])


@router.get("", response_model=ApiResponse[list[TagRead]])
async def list_tags(db: DbSession):
    rows = await contact_service.list_tags_detailed(db)
    return ApiResponse(
        data=[
            TagRead(
                id=tag.id,
                name=tag.name,
                color=tag.color,
                description=tag.description,
                count=count,
            )
            for tag, count in rows
        ]
    )


@router.post("", response_model=ApiResponse[TagRead], status_code=status.HTTP_201_CREATED)
async def create_tag(db: DbSession, body: TagCreate):
    tag, count = await contact_service.create_tag(
        db, name=body.name, color=body.color, description=body.description
    )
    return ApiResponse(
        data=TagRead(
            id=tag.id,
            name=tag.name,
            color=tag.color,
            description=tag.description,
            count=count,
        )
    )


@router.patch("/{tag_id}", response_model=ApiResponse[TagRead])
async def update_tag(db: DbSession, tag_id: str, body: TagUpdate):
    tag, count = await contact_service.update_tag(
        db, tag_id, name=body.name, color=body.color, description=body.description
    )
    return ApiResponse(
        data=TagRead(
            id=tag.id,
            name=tag.name,
            color=tag.color,
            description=tag.description,
            count=count,
        )
    )


@router.delete("/{tag_id}", response_model=SuccessResponse)
async def delete_tag(db: DbSession, tag_id: str):
    await contact_service.delete_tag(db, tag_id)
    return SuccessResponse()
