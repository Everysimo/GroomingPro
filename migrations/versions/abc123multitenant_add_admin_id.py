"""add admin_id to multiple tables

Revision ID: abc123multitenant
Revises: f5b1ed00ffb8
Create Date: 2024-05-22 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'abc123multitenant'
down_revision = '894a3b54c22e'
branch_labels = None
depends_on = None


def upgrade():
    conn = op.get_bind()
    inspector = sa.inspect(conn)

    # Helper to add column and constraint
    tables = [
        'customers', 'services', 'animal_types', 'breeds', 'sizes', 
        'coat_types', 'time_matrix', 'working_days', 'availabilities', 
        'webhook_subscriptions'
    ]
    
    for table in tables:
        # Check if column exists first (idempotency)
        columns = [c['name'] for c in inspector.get_columns(table)]
        if 'admin_id' not in columns:
            # 1. Add nullable column
            with op.batch_alter_table(table, schema=None) as batch_op:
                batch_op.add_column(sa.Column('admin_id', sa.Integer(), nullable=True))
            
            # 2. Populate with default admin (ID 1)
            op.execute(f"UPDATE {table} SET admin_id = 1")
            
            # 3. Alter to not null and add FK
            with op.batch_alter_table(table, schema=None) as batch_op:
                batch_op.alter_column('admin_id', existing_type=sa.Integer(), nullable=False)
                batch_op.create_foreign_key(f'fk_{table}_admin_id', 'admins', ['admin_id'], ['id'])

    # Helper to safely drop unique constraint on a column
    def drop_unique_on_column(table_name, column_name):
        # Fallback to inspection if named
        try:
            constraints = inspector.get_unique_constraints(table_name)
            for c in constraints:
                if c['column_names'] == [column_name] and c['name']:
                    with op.batch_alter_table(table_name, schema=None) as batch_op:
                        batch_op.drop_constraint(c['name'], type_='unique')
                    # We found and dropped it, so we can return. 
                    # If there are multiple (unlikely), we might want to continue, 
                    # but typically there's only one unique constraint per column set.
                    # However, to be safe against the "blind drop" causing transaction aborts,
                    # we ONLY drop what we find via inspection.
        except Exception as e:
            print(f"Error dropping unique constraint on {table_name}.{column_name}: {e}")
            pass

    # Helper to safely drop named unique constraint
    def drop_unique_named(table_name, constraint_name):
        try:
            constraints = inspector.get_unique_constraints(table_name)
            for c in constraints:
                if c['name'] == constraint_name:
                    with op.batch_alter_table(table_name, schema=None) as batch_op:
                        batch_op.drop_constraint(constraint_name, type_='unique')
                    break
        except Exception as e:
            print(f"Error dropping named unique constraint {constraint_name} on {table_name}: {e}")
            pass

    # Helper to safely create unique constraint if it doesn't exist
    def create_unique_if_not_exists(table_name, constraint_name, columns):
        try:
            constraints = inspector.get_unique_constraints(table_name)
            existing_names = [c['name'] for c in constraints]
            
            if constraint_name not in existing_names:
                with op.batch_alter_table(table_name, schema=None) as batch_op:
                    batch_op.create_unique_constraint(constraint_name, columns)
        except Exception as e:
            print(f"Error creating unique constraint {constraint_name} on {table_name}: {e}")
            # We don't suppress here because if it fails due to data duplication, we want to know.
            # But if we suppress, we risk leaving the DB in inconsistent state.
            # However, to match previous "idempotent" attempt, maybe we should pass?
            # NO. In Postgres, if this fails, the transaction is aborted. 
            # So we can't really "catch and continue" in the same transaction anyway.
            raise e

    # Customer: admin_id + phone
    drop_unique_on_column('customers', 'phone')
    create_unique_if_not_exists('customers', 'unique_customer_phone_per_admin', ['admin_id', 'phone'])

    # AnimalType: admin_id + name
    drop_unique_on_column('animal_types', 'name')
    create_unique_if_not_exists('animal_types', 'unique_animal_type_per_admin', ['admin_id', 'name'])

    # Size: admin_id + name
    drop_unique_on_column('sizes', 'name')
    create_unique_if_not_exists('sizes', 'unique_size_per_admin', ['admin_id', 'name'])

    # CoatType: admin_id + name
    drop_unique_on_column('coat_types', 'name')
    create_unique_if_not_exists('coat_types', 'unique_coat_type_per_admin', ['admin_id', 'name'])

    # TimeMatrix: admin_id + ...
    drop_unique_named('time_matrix', 'unique_time_matrix')
    create_unique_if_not_exists('time_matrix', 'unique_time_matrix_per_admin', ['admin_id', 'animal_type_id', 'size_id', 'coat_type_id', 'service_id'])

    # WorkingDay: admin_id + day_of_week
    drop_unique_on_column('working_days', 'day_of_week')
    create_unique_if_not_exists('working_days', 'unique_working_day_per_admin', ['admin_id', 'day_of_week'])

    # Availability: admin_id + specific_date
    drop_unique_on_column('availabilities', 'specific_date')
    create_unique_if_not_exists('availabilities', 'unique_availability_per_admin', ['admin_id', 'specific_date'])



def downgrade():
    # We won't implement strict downgrade for this complex migration as it involves data loss/merge
    pass
