Run this after pulling the latest code if your database was created before `custom_actor_id` was added:

```sql
ALTER TABLE "competitors"
ADD COLUMN IF NOT EXISTS "custom_actor_id" text;
```

Or apply the SQL file in [0001_add_custom_actor_id.sql](/C:/Users/user/Desktop/Apify/scoutiq/lib/db/migrations/0001_add_custom_actor_id.sql).
