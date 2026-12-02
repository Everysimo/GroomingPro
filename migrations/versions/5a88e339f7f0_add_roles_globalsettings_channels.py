"""Add roles, GlobalSettings, and preferred_channel

Revision ID: 5a88e339f7f0
Revises: 4f77d228e6e9
Create Date: 2026-03-25 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector

# revision identifiers, used by Alembic.
revision = '5a88e339f7f0'
down_revision = '4f77d228e6e9'
branch_labels = None
depends_on = None

def upgrade():
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)

    # 1) Add role to Admin
    if 'admins' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('admins')]
        if 'role' not in columns:
            with op.batch_alter_table('admins', schema=None) as batch_op:
                batch_op.add_column(sa.Column('role', sa.String(length=20), nullable=False, server_default='groomer'))

    # 2) Create GlobalSettings table
    if 'global_settings' not in inspector.get_table_names():
        op.create_table('global_settings',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('whatsapp_phone_number_id', sa.String(length=50), nullable=True),
            sa.Column('whatsapp_business_account_id', sa.String(length=50), nullable=True),
            sa.Column('whatsapp_access_token', sa.Text(), nullable=True),
            sa.Column('telegram_bot_token', sa.String(length=100), nullable=True),
            sa.Column('telegram_bot_username', sa.String(length=100), nullable=True),
            sa.Column('sms_api_key', sa.String(length=100), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.PrimaryKeyConstraint('id')
        )

    # 3) Update StoreSettings
    if 'store_settings' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('store_settings')]
        with op.batch_alter_table('store_settings', schema=None) as batch_op:
            if 'is_whatsapp_enabled' not in columns:
                batch_op.add_column(sa.Column('is_whatsapp_enabled', sa.Boolean(), nullable=True, server_default='1'))
            if 'is_telegram_enabled' not in columns:
                batch_op.add_column(sa.Column('is_telegram_enabled', sa.Boolean(), nullable=True, server_default='1'))
            if 'is_sms_enabled' not in columns:
                batch_op.add_column(sa.Column('is_sms_enabled', sa.Boolean(), nullable=True, server_default='1'))
            
            # Check constraint and drop it before dropping column
            constraints = inspector.get_unique_constraints('store_settings')
            constraint_names = [c['name'] for c in constraints]
            if 'unique_whatsapp_phone_number_id' in constraint_names or any(c.get('column_names') == ['whatsapp_phone_number_id'] for c in constraints):
                # We try to drop by name, or fall back to standard drop if the name matches
                for c in constraints:
                    if c.get('name') == 'unique_whatsapp_phone_number_id' or c.get('column_names') == ['whatsapp_phone_number_id']:
                        if c.get('name'):
                            batch_op.drop_constraint(c['name'], type_='unique')
                        break

            # Remove old credentials if they exist
            if 'whatsapp_phone_number_id' in columns:
                batch_op.drop_column('whatsapp_phone_number_id')
            if 'whatsapp_business_account_id' in columns:
                batch_op.drop_column('whatsapp_business_account_id')
            if 'whatsapp_access_token' in columns:
                batch_op.drop_column('whatsapp_access_token')
            if 'telegram_bot_token' in columns:
                batch_op.drop_column('telegram_bot_token')
            if 'telegram_bot_username' in columns:
                batch_op.drop_column('telegram_bot_username')

    # 4) Update Customer
    if 'customers' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('customers')]
        if 'preferred_channel' not in columns:
            with op.batch_alter_table('customers', schema=None) as batch_op:
                batch_op.add_column(sa.Column('preferred_channel', sa.String(length=20), nullable=True))

def downgrade():
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)

    if 'customers' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('customers')]
        if 'preferred_channel' in columns:
            with op.batch_alter_table('customers', schema=None) as batch_op:
                batch_op.drop_column('preferred_channel')

    if 'store_settings' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('store_settings')]
        with op.batch_alter_table('store_settings', schema=None) as batch_op:
            if 'is_sms_enabled' in columns:
                batch_op.drop_column('is_sms_enabled')
            if 'is_telegram_enabled' in columns:
                batch_op.drop_column('is_telegram_enabled')
            if 'is_whatsapp_enabled' in columns:
                batch_op.drop_column('is_whatsapp_enabled')
            
            # Re-add old credentials (without data, just schema)
            if 'whatsapp_phone_number_id' not in columns:
                batch_op.add_column(sa.Column('whatsapp_phone_number_id', sa.String(length=50), nullable=True))
            if 'whatsapp_business_account_id' not in columns:
                batch_op.add_column(sa.Column('whatsapp_business_account_id', sa.String(length=50), nullable=True))
            if 'whatsapp_access_token' not in columns:
                batch_op.add_column(sa.Column('whatsapp_access_token', sa.Text(), nullable=True))
            if 'telegram_bot_token' not in columns:
                batch_op.add_column(sa.Column('telegram_bot_token', sa.String(length=100), nullable=True))
            if 'telegram_bot_username' not in columns:
                batch_op.add_column(sa.Column('telegram_bot_username', sa.String(length=100), nullable=True))

    if 'global_settings' in inspector.get_table_names():
        op.drop_table('global_settings')

    if 'admins' in inspector.get_table_names():
        columns = [c['name'] for c in inspector.get_columns('admins')]
        if 'role' in columns:
            with op.batch_alter_table('admins', schema=None) as batch_op:
                batch_op.drop_column('role')
