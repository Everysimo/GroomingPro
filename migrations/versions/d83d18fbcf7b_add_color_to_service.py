"""Add color to service

Revision ID: d83d18fbcf7b
Revises: dfac8bf205f6
Create Date: 2026-02-16 19:24:23.713261

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd83d18fbcf7b'
down_revision = 'dfac8bf205f6'
branch_labels = None
depends_on = None


def upgrade():
    try:
        op.add_column('services', sa.Column('color', sa.String(length=7), nullable=True, server_default='#3B82F6'))
    except Exception:
        pass


def downgrade():
    try:
        op.drop_column('services', 'color')
    except Exception:
        pass
