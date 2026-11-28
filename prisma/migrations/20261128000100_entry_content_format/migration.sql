-- Existing entries are plain text; only entries explicitly marked markdown are rendered as Markdown.
ALTER TABLE "CalendarEntry" ADD COLUMN "contentFormat" TEXT NOT NULL DEFAULT 'plain';
