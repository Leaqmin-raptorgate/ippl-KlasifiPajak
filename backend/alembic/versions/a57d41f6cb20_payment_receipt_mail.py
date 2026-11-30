"""Add durable subscription payment receipt delivery state.

Revision ID: a57d41f6cb20
Revises: f36c93d2b8a1
"""

import sqlalchemy as sa
from sqlalchemy.dialects import mysql

from alembic import op

revision = "a57d41f6cb20"
down_revision = "f36c93d2b8a1"
branch_labels = None
depends_on = None


def upgrade():
    """Create the receipt outbox without storing a recipient address."""
    dt = mysql.DATETIME(fsp=6)
    op.create_table(
        "payment_receipt_mail",
        sa.Column(
            "order_id", sa.String(64), sa.ForeignKey("subscription_orders.id"), primary_key=True
        ),
        sa.Column("settled_at", dt, nullable=False),
        sa.Column("subscription_ends_at", dt, nullable=False),
        sa.Column("sandbox", sa.Boolean(), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("attempts", sa.Integer(), nullable=False),
        sa.Column("next_attempt_at", dt, nullable=False),
        sa.Column("claim_token", sa.String(64), nullable=True),
        sa.Column("claimed_until", dt, nullable=True),
        sa.Column("sent_at", dt, nullable=True),
    )


def downgrade():
    """Remove receipt delivery state."""
    op.drop_table("payment_receipt_mail")
