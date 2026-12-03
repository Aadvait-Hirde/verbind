CREATE TABLE "artifact_sections" (
	"artifact_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "artifact_sections_artifact_id_position_pk" PRIMARY KEY("artifact_id","position")
);
--> statement-breakpoint
ALTER TABLE "artifact_sections" ADD CONSTRAINT "artifact_sections_artifact_id_artifacts_id_fk" FOREIGN KEY ("artifact_id") REFERENCES "public"."artifacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "artifact_sections_text_search" ON "artifact_sections" USING gin (to_tsvector('simple', "body"));