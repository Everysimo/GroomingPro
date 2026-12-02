"""add_scheduled_fields

Revision ID: 6b6ae70c21f0
Revises: d683f353ce8c
Create Date: 2026-03-17 13:02:43.612235

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.engine.reflection import Inspector


# revision identifiers, used by Alembic.
revision = '6b6ae70c21f0'
down_revision = 'd683f353ce8c'
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    inspector = Inspector.from_engine(conn)
    columns = [c['name'] for c in inspector.get_columns('auto_messages')]

    with op.batch_alter_table('auto_messages', schema=None) as batch_op:
        if 'message_type' not in columns:
            batch_op.add_column(sa.Column('message_type', sa.String(length=20), nullable=True))
        if 'frequency' not in columns:
            batch_op.add_column(sa.Column('frequency', sa.String(length=20), nullable=True))
        if 'scheduled_time' not in columns:
            batch_op.add_column(sa.Column('scheduled_time', sa.String(length=5), nullable=True))
        if 'scheduled_date' not in columns:
            batch_op.add_column(sa.Column('scheduled_date', sa.Date(), nullable=True))
        if 'week_day' not in columns:
            batch_op.add_column(sa.Column('week_day', sa.Integer(), nullable=True))
        if 'month_day' not in columns:
            batch_op.add_column(sa.Column('month_day', sa.Integer(), nullable=True))
        if 'next_run_at' not in columns:
            batch_op.add_column(sa.Column('next_run_at', sa.DateTime(), nullable=True))
        if 'recipients_type' not in columns:
            batch_op.add_column(sa.Column('recipients_type', sa.String(length=20), nullable=True))
        if 'manual_recipients' not in columns:
            batch_op.add_column(sa.Column('manual_recipients', sa.Text(), nullable=True))

def downgrade():
    with op.batch_alter_table('auto_messages', schema=None) as batch_op:
        batch_op.drop_column('manual_recipients')
        batch_op.drop_column('recipients_type')
        batch_op.drop_column('next_run_at')
        batch_op.drop_column('month_day')
        batch_op.drop_column('week_day')
        batch_op.drop_column('scheduled_date')
        batch_op.drop_column('scheduled_time')
        batch_op.drop_column('frequency')
        batch_op.drop_column('message_type')
