-- Read receipts for all non-Match chats (page/event/trip community messages
-- and job/service inquiry messages), matching Match chat's single/double ticks.
ALTER TABLE community_messages ADD COLUMN read_at TEXT;
ALTER TABLE job_inquiry_messages ADD COLUMN read_at TEXT;
