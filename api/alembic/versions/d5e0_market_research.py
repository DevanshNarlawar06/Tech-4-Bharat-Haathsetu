"""Market research kept for a week, shared by every maker of the same kind of piece.

Hand-written. upgrade() only adds one table.

Revision ID: d5e0_market_research
Revises: c4d0_name_local
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d5e0_market_research"
down_revision: str | None = "c4d0_name_local"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    # A laptop running scripts/dev_local.py against the shared database may
    # have created it already (see c3d0_media_files).
    if op.get_context().as_sql or not sa.inspect(bind).has_table("market_research"):
        op.create_table(
            "market_research",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("key", sa.String(40), nullable=False),
            sa.Column("query", sa.JSON(), nullable=False),
            sa.Column("findings", sa.JSON(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_market_research_key", "market_research", ["key"])
    # Only the API's own role reads it, like every other table.
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE market_research ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("market_research")
