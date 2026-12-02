"""add whatsapp_phone_number_id to store_settings

Revision ID: def456whatsapp
Revises: abc123multitenant
Create Date: 2024-05-22 13:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'def456whatsapp'
down_revision = 'abc123multitenant'
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = [c['name'] for c in inspector.get_columns('store_settings')]
    
    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        if 'whatsapp_phone_number_id' not in columns:
            batch_op.add_column(sa.Column('whatsapp_phone_number_id', sa.String(50), nullable=True))
        
    # Check constraint separately to be safe with batch mode
    constraints = inspector.get_unique_constraints('store_settings')
    constraint_names = [c['name'] for c in constraints]
    
    if 'unique_whatsapp_phone_number_id' not in constraint_names:
        with op.batch_alter_table('store_settings', schema=None) as batch_op:
            batch_op.create_unique_constraint('unique_whatsapp_phone_number_id', ['whatsapp_phone_number_id'])


def downgrade():
    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        batch_op.drop_constraint('unique_whatsapp_phone_number_id', type_='unique')
        batch_op.drop_column('whatsapp_phone_number_id')
