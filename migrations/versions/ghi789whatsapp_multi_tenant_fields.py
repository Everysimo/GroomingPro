"""add whatsapp multi tenant fields

Revision ID: ghi789whatsapp
Revises: def456whatsapp
Create Date: 2026-03-12 14:00:00.000000

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = 'ghi789whatsapp'
down_revision = 'def456whatsapp'
branch_labels = None
depends_on = None

def upgrade():
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = [c['name'] for c in inspector.get_columns('store_settings')]

    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        if 'whatsapp_business_account_id' not in columns:
            batch_op.add_column(sa.Column('whatsapp_business_account_id', sa.String(50), nullable=True))
        if 'whatsapp_access_token' not in columns:
            batch_op.add_column(sa.Column('whatsapp_access_token', sa.Text(), nullable=True)) # Use Text for long tokens

def downgrade():
    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        batch_op.drop_column('whatsapp_access_token')
        batch_op.drop_column('whatsapp_business_account_id')
