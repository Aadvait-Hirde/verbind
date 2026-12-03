CREATE TABLE "quota_buckets" (
	"key" text NOT NULL,
	"minute" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "quota_buckets_key_minute_pk" PRIMARY KEY("key","minute")
);
--> statement-breakpoint
CREATE INDEX "quota_buckets_minute_index" ON "quota_buckets" USING btree ("minute");