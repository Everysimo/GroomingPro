"""Add retry_count and message_type to auto_message_sends

Revision ID: 8f4a2b3c4d5e
Revises: 7e3f3e9b2a10
Create Date: 2026-03-02 18:00:00

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '8f4a2b3c4d5e'
down_revision = '6ac2632b0514'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('auto_message_sends', schema=None) as batch_op:
        batch_op.add_column(sa.Column('retry_count', sa.Integer(), server_default='0', nullable=False))
        batch_op.add_column(sa.Column('message_type', sa.String(length=50), nullable=True))


def downgrade():
    with op.batch_alter_table('auto_message_sends', schema=None) as batch_op:
        batch_op.drop_column('message_type')
        batch_op.drop_column('retry_count')
