CREATE TABLE "cluster_catalog" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"catalog_id" integer NOT NULL UNIQUE,
	"name" text NOT NULL,
	"all_names" text,
	"normalized_name" text NOT NULL,
	"normalized_aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cluster_images" ADD COLUMN "category" text DEFAULT 'cluster' NOT NULL;--> statement-breakpoint
CREATE INDEX "cluster_catalog_normalized_name_idx" ON "cluster_catalog" ("normalized_name");--> statement-breakpoint
CREATE INDEX "cluster_images_category_order_idx" ON "cluster_images" ("cluster_id","category","sort_order");