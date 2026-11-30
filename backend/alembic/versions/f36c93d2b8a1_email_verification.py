"""Add verification state and exempt existing accounts without backdating verification.

Revision ID: f36c93d2b8a1
Revises: d8f0a1c64e27
"""

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision = "f36c93d2b8a1"
down_revision = "d8f0a1c64e27"
branch_labels = None
depends_on = None


def upgrade():
    """Preserve existing sign-in access and require verification for new users."""
    op.add_column("users", sa.Column("email_verified_at", mysql.DATETIME(fsp=6), nullable=True))
    op.add_column(
        "users",
        sa.Column(
            "email_verification_exempt", sa.Boolean(), nullable=False, server_default=sa.true()
        ),
    )
    op.alter_column(
        "users",
        "email_verification_exempt",
        server_default=sa.false(),
        existing_type=sa.Boolean(),
        existing_nullable=False,
    )
    op.create_table(
        "email_verification_tokens",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.String(64), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("expires_at_utc", mysql.DATETIME(fsp=6), nullable=False),
        sa.Column("used_at", mysql.DATETIME(fsp=6), nullable=True),
    )
    op.create_index(
        "ix_email_verification_tokens_user_id", "email_verification_tokens", ["user_id"]
    )


def downgrade():
    """Remove verification tokens and account fields."""
    op.drop_table("email_verification_tokens")
    op.drop_column("users", "email_verification_exempt")
    op.drop_column("users", "email_verified_at")
