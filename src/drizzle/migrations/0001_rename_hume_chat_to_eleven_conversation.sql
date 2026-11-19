DO $$
BEGIN
	IF EXISTS (
		SELECT 1
		FROM information_schema.columns
		WHERE table_name = 'conversations'
			AND column_name = 'humeChatId'
	)
	AND NOT EXISTS (
		SELECT 1
		FROM information_schema.columns
		WHERE table_name = 'conversations'
			AND column_name = 'elevenConversationId'
	) THEN
		ALTER TABLE "conversations"
		RENAME COLUMN "humeChatId" TO "elevenConversationId";
	END IF;
END
$$;
