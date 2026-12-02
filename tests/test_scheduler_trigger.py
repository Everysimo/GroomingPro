import unittest
from unittest.mock import patch, MagicMock
from datetime import datetime, date
import pytz
from app.scheduler import check_system_batch_job
from app.models.scheduler_log import SchedulerLog
from app import create_app, db

class TestSchedulerTrigger(unittest.TestCase):
    def setUp(self):
        self.app = create_app('testing')
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.create_all()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    @patch('app.scheduler.run_daily_batch_job')
    @patch('app.scheduler.datetime')
    def test_trigger_at_10am_rome(self, mock_datetime, mock_run_batch):
        # Setup Rome timezone
        rome_tz = pytz.timezone('Europe/Rome')
        target_time = datetime(2026, 3, 17, 10, 0, 0, tzinfo=rome_tz)
        mock_datetime.now.return_value = target_time
        mock_datetime.utcnow.return_value = datetime(2026, 3, 17, 9, 0, 0) # UTC
        
        # Mock success return with correct flat structure
        mock_run_batch.return_value = {
            "total_found": 10,
            "processed": 10,
            "success": 8,
            "failed": 2,
            "details": []
        }
        
        # Call the function
        check_system_batch_job(self.app)
        
        # Verify it ran
        mock_run_batch.assert_called_once()
        
        # Verify Log created
        log = SchedulerLog.query.first()
        self.assertIsNotNone(log)
        self.assertEqual(log.run_date, date(2026, 3, 17))
        self.assertEqual(log.status, 'success')
        self.assertEqual(log.trigger_type, 'scheduled')

    @patch('app.scheduler.run_daily_batch_job')
    @patch('app.scheduler.datetime')
    def test_idempotency_at_10am_rome(self, mock_datetime, mock_run_batch):
        rome_tz = pytz.timezone('Europe/Rome')
        target_time = datetime(2026, 3, 17, 10, 5, 0, tzinfo=rome_tz)
        mock_datetime.now.return_value = target_time
        
        # Create existing log
        log = SchedulerLog(
            run_date=date(2026, 3, 17),
            status='success',
            trigger_type='scheduled'
        )
        db.session.add(log)
        db.session.commit()
        
        check_system_batch_job(self.app)
        
        mock_run_batch.assert_not_called()

if __name__ == '__main__':
    unittest.main()
