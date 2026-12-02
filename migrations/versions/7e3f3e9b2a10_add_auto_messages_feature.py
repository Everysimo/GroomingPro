"""Add Auto Messages feature (settings, templates, sends)

Revision ID: 7e3f3e9b2a10
Revises: 6b007f48e7a7
Create Date: 2026-02-24 12:01:00

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector


# revision identifiers, used by Alembic.
revision = '7e3f3e9b2a10'
down_revision = '6b007f48e7a7'
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    existing_tables = inspector.get_table_names()

    if 'auto_message_settings' not in existing_tables:
        op.create_table(
            'auto_message_settings',
            sa.Column('admin_id', sa.Integer(), nullable=False),
            sa.Column('service_enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('quota_total', sa.Integer(), nullable=False, server_default='50'),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['admin_id'], ['admins.id']),
            sa.PrimaryKeyConstraint('admin_id')
        )

    if 'auto_messages' not in existing_tables:
        op.create_table(
            'auto_messages',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('admin_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(length=100), nullable=True),
            sa.Column('content', sa.Text(), nullable=False),
            sa.Column('offset_minutes', sa.Integer(), nullable=True),
            sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
            sa.Column('created_at', sa.DateTime(), nullable=True),
            sa.Column('updated_at', sa.DateTime(), nullable=True),
            sa.ForeignKeyConstraint(['admin_id'], ['admins.id']),
            sa.PrimaryKeyConstraint('id')
        )
        op.create_index('ix_auto_messages_admin_id', 'auto_messages', ['admin_id'])
        op.create_index('ix_auto_messages_active', 'auto_messages', ['is_active'])

    if 'auto_message_sends' not in existing_tables:
        op.create_table(
            'auto_message_sends',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('admin_id', sa.Integer(), nullable=False),
            sa.Column('booking_id', sa.Integer(), nullable=False),
            sa.Column('template_id', sa.Integer(), nullable=True),
            sa.Column('content_snapshot', sa.Text(), nullable=True),
            sa.Column('scheduled_at', sa.DateTime(), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='pending'),
            sa.Column('sent_at', sa.DateTime(), nullable=True),
            sa.Column('failure_reason', sa.Text(), nullable=True),
            sa.ForeignKeyConstraint(['admin_id'], ['admins.id']),
            sa.ForeignKeyConstraint(['booking_id'], ['bookings.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['template_id'], ['auto_messages.id']),
            sa.PrimaryKeyConstraint('id'),
            sa.UniqueConstraint('booking_id', 'template_id', name='uq_auto_message_sends_booking_template')
        )
        op.create_index('ix_auto_message_sends_booking', 'auto_message_sends', ['booking_id'])
        op.create_index('ix_auto_message_sends_scheduled', 'auto_message_sends', ['scheduled_at'])


def downgrade():
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    existing_tables = inspector.get_table_names()

    if 'auto_message_sends' in existing_tables:
        op.drop_table('auto_message_sends')
    if 'auto_messages' in existing_tables:
        op.drop_index('ix_auto_messages_admin_id', table_name='auto_messages')
        op.drop_index('ix_auto_messages_active', table_name='auto_messages')
        op.drop_table('auto_messages')
    if 'auto_message_settings' in existing_tables:
        op.drop_table('auto_message_settings')
