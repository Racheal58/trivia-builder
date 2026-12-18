CREATE TABLE "trivia_bank_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" text,
	"category" text DEFAULT 'General' NOT NULL,
	"region" text,
	"difficulty" text,
	"round_no" integer,
	"position_no" integer,
	"mcq" text,
	"option_a" text,
	"option_b" text,
	"option_c" text,
	"option_d" text,
	"correct_option" text,
	"answer" text,
	"tf_statement" text,
	"tf_answer" boolean,
	"free_text" text,
	"accepted_answers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"host_context" text,
	"source_url" text,
	"source" text DEFAULT 'bank_seed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trivia_bank_questions_question_id_unique" UNIQUE("question_id")
);
--> statement-breakpoint
CREATE TABLE "trivia_decks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text,
	"title" text DEFAULT 'Trivia Deck' NOT NULL,
	"active_round_id" text DEFAULT 'round-1' NOT NULL,
	"rounds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
