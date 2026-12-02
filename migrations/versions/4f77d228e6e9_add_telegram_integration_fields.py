"""Add Telegram integration fields

Revision ID: 4f77d228e6e9
Revises: bcd44ad53158
Create Date: 2026-03-19 16:50:11.924414

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '4f77d228e6e9'
down_revision = 'bcd44ad53158'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        batch_op.add_column(sa.Column('telegram_bot_token', sa.String(length=100), nullable=True))
        batch_op.add_column(sa.Column('telegram_bot_username', sa.String(length=100), nullable=True))

    with op.batch_alter_table('customers', schema=None) as batch_op:
        batch_op.add_column(sa.Column('telegram_chat_id', sa.String(length=100), nullable=True))
        batch_op.add_column(sa.Column('telegram_opt_in', sa.Boolean(), nullable=True, default=False))

    with op.batch_alter_table('auto_message_sends', schema=None) as batch_op:
        batch_op.add_column(sa.Column('channel', sa.String(length=20), nullable=True, server_default='whatsapp'))

    with op.batch_alter_table('automation_rules', schema=None) as batch_op:
        batch_op.add_column(sa.Column('channel', sa.String(length=20), nullable=True, server_default='whatsapp'))

def downgrade():
    with op.batch_alter_table('automation_rules', schema=None) as batch_op:
        batch_op.drop_column('channel')

    with op.batch_alter_table('auto_message_sends', schema=None) as batch_op:
        batch_op.drop_column('channel')

    with op.batch_alter_table('customers', schema=None) as batch_op:
        batch_op.drop_column('telegram_opt_in')
        batch_op.drop_column('telegram_chat_id')

    with op.batch_alter_table('store_settings', schema=None) as batch_op:
        batch_op.drop_column('telegram_bot_username')
        batch_op.drop_column('telegram_bot_token')
