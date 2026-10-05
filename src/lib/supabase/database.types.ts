// Generated from the "capstoneproject" Supabase schema (supabase/migrations).
// Do not edit by hand. Regenerate after every migration, e.g.
//   npx supabase gen types typescript --project-id nlzkavevdrzqczkexdjd > src/lib/supabase/database.types.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      alert_configurations: {
        Row: {
          center_id: string | null
          created_at: string
          deadline_type: string | null
          id: string
          is_enabled: boolean
          kind: string
          name: string
          reminder_days: number[]
          theme_id: string | null
          updated_at: string
        }
        Insert: {
          center_id?: string | null
          created_at?: string
          deadline_type?: string | null
          id?: string
          is_enabled?: boolean
          kind?: string
          name: string
          reminder_days?: number[]
          theme_id?: string | null
          updated_at?: string
        }
        Update: {
          center_id?: string | null
          created_at?: string
          deadline_type?: string | null
          id?: string
          is_enabled?: boolean
          kind?: string
          name?: string
          reminder_days?: number[]
          theme_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "alert_configurations_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_configurations_deadline_type_fkey"
            columns: ["deadline_type"]
            isOneToOne: false
            referencedRelation: "deadline_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "alert_configurations_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "themes"
            referencedColumns: ["id"]
          },
        ]
      }
      alert_events: {
        Row: {
          alert_configuration_id: string | null
          center_id: string | null
          conference_id: string | null
          created_at: string
          deadline_id: string | null
          dedupe_key: string
          detail: string | null
          due_date: string | null
          edition_id: string | null
          id: string
          kind: string
          title: string
          window_days: number | null
        }
        Insert: {
          alert_configuration_id?: string | null
          center_id?: string | null
          conference_id?: string | null
          created_at?: string
          deadline_id?: string | null
          dedupe_key: string
          detail?: string | null
          due_date?: string | null
          edition_id?: string | null
          id?: string
          kind: string
          title: string
          window_days?: number | null
        }
        Update: {
          alert_configuration_id?: string | null
          center_id?: string | null
          conference_id?: string | null
          created_at?: string
          deadline_id?: string | null
          dedupe_key?: string
          detail?: string | null
          due_date?: string | null
          edition_id?: string | null
          id?: string
          kind?: string
          title?: string
          window_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "alert_events_alert_configuration_id_fkey"
            columns: ["alert_configuration_id"]
            isOneToOne: false
            referencedRelation: "alert_configurations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_deadline_id_fkey"
            columns: ["deadline_id"]
            isOneToOne: false
            referencedRelation: "deadlines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alert_events_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          changed_fields: Json | null
          created_at: string
          id: number
          record_id: string | null
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          changed_fields?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          changed_fields?: Json | null
          created_at?: string
          id?: never
          record_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      centers: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      conference_center_interests: {
        Row: {
          center_id: string
          conference_id: string
          created_at: string
          notes: string | null
          relevance: Database["public"]["Enums"]["relevance_level"]
          updated_at: string
        }
        Insert: {
          center_id: string
          conference_id: string
          created_at?: string
          notes?: string | null
          relevance?: Database["public"]["Enums"]["relevance_level"]
          updated_at?: string
        }
        Update: {
          center_id?: string
          conference_id?: string
          created_at?: string
          notes?: string | null
          relevance?: Database["public"]["Enums"]["relevance_level"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_center_interests_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conference_center_interests_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_editions: {
        Row: {
          city: string | null
          conference_id: string
          country: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          edition_label: string | null
          edition_url: string | null
          end_date: string | null
          estimated_lodging_cost: number | null
          estimated_total_cost: number | null
          estimated_travel_cost: number | null
          format: Database["public"]["Enums"]["conference_format"] | null
          id: string
          information_status: Database["public"]["Enums"]["information_status"]
          last_verified_at: string | null
          notes: string | null
          participating_organizations: string[] | null
          region: string | null
          registration_cost: number | null
          start_date: string | null
          updated_at: string
          venue: string | null
          year: number
        }
        Insert: {
          city?: string | null
          conference_id: string
          country?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edition_label?: string | null
          edition_url?: string | null
          end_date?: string | null
          estimated_lodging_cost?: number | null
          estimated_total_cost?: number | null
          estimated_travel_cost?: number | null
          format?: Database["public"]["Enums"]["conference_format"] | null
          id?: string
          information_status?: Database["public"]["Enums"]["information_status"]
          last_verified_at?: string | null
          notes?: string | null
          participating_organizations?: string[] | null
          region?: string | null
          registration_cost?: number | null
          start_date?: string | null
          updated_at?: string
          venue?: string | null
          year: number
        }
        Update: {
          city?: string | null
          conference_id?: string
          country?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          edition_label?: string | null
          edition_url?: string | null
          end_date?: string | null
          estimated_lodging_cost?: number | null
          estimated_total_cost?: number | null
          estimated_travel_cost?: number | null
          format?: Database["public"]["Enums"]["conference_format"] | null
          id?: string
          information_status?: Database["public"]["Enums"]["information_status"]
          last_verified_at?: string | null
          notes?: string | null
          participating_organizations?: string[] | null
          region?: string | null
          registration_cost?: number | null
          start_date?: string | null
          updated_at?: string
          venue?: string | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "conference_editions_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conference_editions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conference_themes: {
        Row: {
          conference_id: string
          created_at: string
          theme_id: string
        }
        Insert: {
          conference_id: string
          created_at?: string
          theme_id: string
        }
        Update: {
          conference_id?: string
          created_at?: string
          theme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conference_themes_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conference_themes_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "themes"
            referencedColumns: ["id"]
          },
        ]
      }
      conferences: {
        Row: {
          acronym: string | null
          audience: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          description: string | null
          id: string
          is_active: boolean
          is_recurring: boolean
          name: string
          normalized_name: string | null
          notes: string | null
          official_domain: string | null
          official_website: string | null
          organizer: string | null
          orientation: string | null
          updated_at: string
        }
        Insert: {
          acronym?: string | null
          audience?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          name: string
          normalized_name?: string | null
          notes?: string | null
          official_domain?: string | null
          official_website?: string | null
          organizer?: string | null
          orientation?: string | null
          updated_at?: string
        }
        Update: {
          acronym?: string | null
          audience?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          is_recurring?: boolean
          name?: string
          normalized_name?: string | null
          notes?: string | null
          official_domain?: string | null
          official_website?: string | null
          organizer?: string | null
          orientation?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "conferences_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deadline_types: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          label: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      deadlines: {
        Row: {
          center_id: string | null
          created_at: string
          deadline_type: string
          due_date: string
          edition_id: string
          id: string
          notes: string | null
          owner_id: string | null
          source_evidence_id: string | null
          updated_at: string
          verification_status: Database["public"]["Enums"]["verification_status"]
        }
        Insert: {
          center_id?: string | null
          created_at?: string
          deadline_type: string
          due_date: string
          edition_id: string
          id?: string
          notes?: string | null
          owner_id?: string | null
          source_evidence_id?: string | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Update: {
          center_id?: string | null
          created_at?: string
          deadline_type?: string
          due_date?: string
          edition_id?: string
          id?: string
          notes?: string | null
          owner_id?: string | null
          source_evidence_id?: string | null
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
        }
        Relationships: [
          {
            foreignKeyName: "deadlines_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_deadline_type_fkey"
            columns: ["deadline_type"]
            isOneToOne: false
            referencedRelation: "deadline_types"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "deadlines_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deadlines_source_evidence_id_fkey"
            columns: ["source_evidence_id"]
            isOneToOne: false
            referencedRelation: "source_evidence"
            referencedColumns: ["id"]
          },
        ]
      }
      edition_evaluations: {
        Row: {
          assessment: string | null
          center_id: string
          created_at: string
          criteria_snapshot: Json
          edition_id: string
          evaluated_at: string
          id: string
          rationale: string | null
          reviewer_id: string | null
          strategic_fit: string | null
          updated_at: string
        }
        Insert: {
          assessment?: string | null
          center_id: string
          created_at?: string
          criteria_snapshot?: Json
          edition_id: string
          evaluated_at?: string
          id?: string
          rationale?: string | null
          reviewer_id?: string | null
          strategic_fit?: string | null
          updated_at?: string
        }
        Update: {
          assessment?: string | null
          center_id?: string
          created_at?: string
          criteria_snapshot?: Json
          edition_id?: string
          evaluated_at?: string
          id?: string
          rationale?: string | null
          reviewer_id?: string | null
          strategic_fit?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "edition_evaluations_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edition_evaluations_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "edition_evaluations_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_deliveries: {
        Row: {
          alert_event_ids: string[]
          created_at: string
          error: string | null
          id: string
          kind: string
          provider: string | null
          provider_message_id: string | null
          recipient_email: string
          report_subscription_id: string | null
          status: string
          subject: string
        }
        Insert: {
          alert_event_ids?: string[]
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          provider?: string | null
          provider_message_id?: string | null
          recipient_email: string
          report_subscription_id?: string | null
          status: string
          subject: string
        }
        Update: {
          alert_event_ids?: string[]
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          provider?: string | null
          provider_message_id?: string | null
          recipient_email?: string
          report_subscription_id?: string | null
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_deliveries_report_subscription_id_fkey"
            columns: ["report_subscription_id"]
            isOneToOne: false
            referencedRelation: "report_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_criteria: {
        Row: {
          center_id: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
          weight: number | null
        }
        Insert: {
          center_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
          weight?: number | null
        }
        Update: {
          center_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_criteria_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
        ]
      }
      extraction_suggestions: {
        Row: {
          conference_id: string | null
          confidence: number | null
          created_at: string
          current_value: Json | null
          edition_id: string | null
          field_name: string
          id: string
          method: Database["public"]["Enums"]["extraction_method"]
          proposed_value: Json | null
          reviewed_at: string | null
          reviewed_by: string | null
          source_evidence_id: string | null
          status: Database["public"]["Enums"]["review_status"]
          submission_id: string | null
          target_table: string
          updated_at: string
        }
        Insert: {
          conference_id?: string | null
          confidence?: number | null
          created_at?: string
          current_value?: Json | null
          edition_id?: string | null
          field_name: string
          id?: string
          method: Database["public"]["Enums"]["extraction_method"]
          proposed_value?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_evidence_id?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          submission_id?: string | null
          target_table: string
          updated_at?: string
        }
        Update: {
          conference_id?: string | null
          confidence?: number | null
          created_at?: string
          current_value?: Json | null
          edition_id?: string | null
          field_name?: string
          id?: string
          method?: Database["public"]["Enums"]["extraction_method"]
          proposed_value?: Json | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          source_evidence_id?: string | null
          status?: Database["public"]["Enums"]["review_status"]
          submission_id?: string | null
          target_table?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "extraction_suggestions_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_suggestions_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_suggestions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_suggestions_source_evidence_id_fkey"
            columns: ["source_evidence_id"]
            isOneToOne: false
            referencedRelation: "source_evidence"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_suggestions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "intake_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      follow_up_actions: {
        Row: {
          action: string
          created_at: string
          created_by: string | null
          due_date: string | null
          id: string
          notes: string | null
          outcome_report_id: string
          owner_id: string | null
          owner_name: string | null
          status: Database["public"]["Enums"]["follow_up_status"]
          updated_at: string
        }
        Insert: {
          action: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          outcome_report_id: string
          owner_id?: string | null
          owner_name?: string | null
          status?: Database["public"]["Enums"]["follow_up_status"]
          updated_at?: string
        }
        Update: {
          action?: string
          created_at?: string
          created_by?: string | null
          due_date?: string | null
          id?: string
          notes?: string | null
          outcome_report_id?: string
          owner_id?: string | null
          owner_name?: string | null
          status?: Database["public"]["Enums"]["follow_up_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_actions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_actions_outcome_report_id_fkey"
            columns: ["outcome_report_id"]
            isOneToOne: false
            referencedRelation: "outcome_reports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_actions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      intake_submissions: {
        Row: {
          conference_id: string | null
          conference_name: string | null
          created_at: string
          edition_id: string | null
          id: string
          kind: Database["public"]["Enums"]["intake_kind"]
          notes: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          search_criteria: Json | null
          status: Database["public"]["Enums"]["review_status"]
          submitted_by: string | null
          submitted_url: string | null
          updated_at: string
        }
        Insert: {
          conference_id?: string | null
          conference_name?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["intake_kind"]
          notes?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          search_criteria?: Json | null
          status?: Database["public"]["Enums"]["review_status"]
          submitted_by?: string | null
          submitted_url?: string | null
          updated_at?: string
        }
        Update: {
          conference_id?: string | null
          conference_name?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["intake_kind"]
          notes?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          search_criteria?: Json | null
          status?: Database["public"]["Enums"]["review_status"]
          submitted_by?: string | null
          submitted_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intake_submissions_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intake_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      job_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: string
          job: string
          started_at: string
          status: string
          summary: Json
          trigger: string
        }
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: string
          job: string
          started_at?: string
          status?: string
          summary?: Json
          trigger?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: string
          job?: string
          started_at?: string
          status?: string
          summary?: Json
          trigger?: string
        }
        Relationships: []
      }
      outcome_reports: {
        Row: {
          attend_again: Database["public"]["Enums"]["attend_again"] | null
          attendees: string[] | null
          center_id: string | null
          contacts: string | null
          created_at: string
          custom_fields: Json
          edition_id: string
          follow_up_due_date: string | null
          id: string
          insights: string | null
          organizations_engaged: string | null
          overall_assessment: string | null
          partnership_opportunities: string | null
          recommended_follow_up: string | null
          research_leads: string | null
          responsible_person: string | null
          speaking_invitations: string | null
          student_opportunities: string | null
          submitted_by: string | null
          updated_at: string
        }
        Insert: {
          attend_again?: Database["public"]["Enums"]["attend_again"] | null
          attendees?: string[] | null
          center_id?: string | null
          contacts?: string | null
          created_at?: string
          custom_fields?: Json
          edition_id: string
          follow_up_due_date?: string | null
          id?: string
          insights?: string | null
          organizations_engaged?: string | null
          overall_assessment?: string | null
          partnership_opportunities?: string | null
          recommended_follow_up?: string | null
          research_leads?: string | null
          responsible_person?: string | null
          speaking_invitations?: string | null
          student_opportunities?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          attend_again?: Database["public"]["Enums"]["attend_again"] | null
          attendees?: string[] | null
          center_id?: string | null
          contacts?: string | null
          created_at?: string
          custom_fields?: Json
          edition_id?: string
          follow_up_due_date?: string | null
          id?: string
          insights?: string | null
          organizations_engaged?: string | null
          overall_assessment?: string | null
          partnership_opportunities?: string | null
          recommended_follow_up?: string | null
          research_leads?: string | null
          responsible_person?: string | null
          speaking_invitations?: string | null
          student_opportunities?: string | null
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "outcome_reports_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outcome_reports_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outcome_reports_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_records: {
        Row: {
          airfare_mileage_cost: number | null
          budget_period: string | null
          center_id: string
          created_at: string
          created_by: string | null
          edition_id: string
          estimated_total: number | null
          expected_attendees: number | null
          funding_source: string | null
          id: string
          lodging_cost: number | null
          notes: string | null
          other_cost: number | null
          registration_cost: number | null
          status_code: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          airfare_mileage_cost?: number | null
          budget_period?: string | null
          center_id: string
          created_at?: string
          created_by?: string | null
          edition_id: string
          estimated_total?: number | null
          expected_attendees?: number | null
          funding_source?: string | null
          id?: string
          lodging_cost?: number | null
          notes?: string | null
          other_cost?: number | null
          registration_cost?: number | null
          status_code?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          airfare_mileage_cost?: number | null
          budget_period?: string | null
          center_id?: string
          created_at?: string
          created_by?: string | null
          edition_id?: string
          estimated_total?: number | null
          expected_attendees?: number | null
          funding_source?: string | null
          id?: string
          lodging_cost?: number | null
          notes?: string | null
          other_cost?: number | null
          registration_cost?: number | null
          status_code?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "planning_records_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_records_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_records_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planning_records_status_code_fkey"
            columns: ["status_code"]
            isOneToOne: false
            referencedRelation: "planning_statuses"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "planning_records_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      planning_statuses: {
        Row: {
          code: string
          created_at: string
          is_active: boolean
          label: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          is_active?: boolean
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          is_active?: boolean
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          center_id: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          is_active: boolean
          pending_approval: boolean
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
        }
        Insert: {
          center_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          is_active?: boolean
          pending_approval?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Update: {
          center_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          is_active?: boolean
          pending_approval?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
        ]
      }
      report_subscriptions: {
        Row: {
          center_id: string | null
          created_at: string
          frequency: Database["public"]["Enums"]["report_frequency"]
          id: string
          include_csv: boolean
          is_enabled: boolean
          last_sent_at: string | null
          next_send_at: string | null
          recipient_email: string
          recipient_name: string | null
          reporting_period_days: number
          sections: string[]
          updated_at: string
        }
        Insert: {
          center_id?: string | null
          created_at?: string
          frequency?: Database["public"]["Enums"]["report_frequency"]
          id?: string
          include_csv?: boolean
          is_enabled?: boolean
          last_sent_at?: string | null
          next_send_at?: string | null
          recipient_email: string
          recipient_name?: string | null
          reporting_period_days?: number
          sections?: string[]
          updated_at?: string
        }
        Update: {
          center_id?: string | null
          created_at?: string
          frequency?: Database["public"]["Enums"]["report_frequency"]
          id?: string
          include_csv?: boolean
          is_enabled?: boolean
          last_sent_at?: string | null
          next_send_at?: string | null
          recipient_email?: string
          recipient_name?: string | null
          reporting_period_days?: number
          sections?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_subscriptions_center_id_fkey"
            columns: ["center_id"]
            isOneToOne: false
            referencedRelation: "centers"
            referencedColumns: ["id"]
          },
        ]
      }
      source_evidence: {
        Row: {
          conference_id: string | null
          created_at: string
          edition_id: string | null
          id: string
          last_checked_at: string | null
          metadata: Json
          source_type: Database["public"]["Enums"]["source_type"]
          submitted_by: string | null
          title: string | null
          updated_at: string
          url: string
          verification_status: Database["public"]["Enums"]["verification_status"]
          verified_at: string | null
          verified_by: string | null
        }
        Insert: {
          conference_id?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          last_checked_at?: string | null
          metadata?: Json
          source_type?: Database["public"]["Enums"]["source_type"]
          submitted_by?: string | null
          title?: string | null
          updated_at?: string
          url: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          conference_id?: string | null
          created_at?: string
          edition_id?: string | null
          id?: string
          last_checked_at?: string | null
          metadata?: Json
          source_type?: Database["public"]["Enums"]["source_type"]
          submitted_by?: string | null
          title?: string | null
          updated_at?: string
          url?: string
          verification_status?: Database["public"]["Enums"]["verification_status"]
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "source_evidence_conference_id_fkey"
            columns: ["conference_id"]
            isOneToOne: false
            referencedRelation: "conferences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "source_evidence_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "conference_editions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "source_evidence_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "source_evidence_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      themes: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      app_role: "admin" | "contributor" | "viewer"
      attend_again: "yes" | "no" | "maybe"
      conference_format: "in_person" | "virtual" | "hybrid"
      extraction_method: "structured" | "ai" | "manual"
      follow_up_status: "open" | "in_progress" | "done" | "cancelled"
      information_status:
        | "not_researched"
        | "not_yet_published"
        | "partial"
        | "complete"
        | "needs_verification"
      intake_kind: "known_conference" | "theme_search" | "manual_recommendation"
      relevance_level: "high" | "medium" | "low" | "potential"
      report_frequency: "weekly" | "biweekly" | "monthly" | "quarterly"
      review_status: "pending" | "approved" | "rejected" | "superseded"
      source_type: "official" | "secondary" | "human"
      verification_status: "unverified" | "verified" | "rejected" | "stale"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "contributor", "viewer"],
      attend_again: ["yes", "no", "maybe"],
      conference_format: ["in_person", "virtual", "hybrid"],
      extraction_method: ["structured", "ai", "manual"],
      follow_up_status: ["open", "in_progress", "done", "cancelled"],
      information_status: [
        "not_researched",
        "not_yet_published",
        "partial",
        "complete",
        "needs_verification",
      ],
      intake_kind: [
        "known_conference",
        "theme_search",
        "manual_recommendation",
      ],
      relevance_level: ["high", "medium", "low", "potential"],
      report_frequency: ["weekly", "biweekly", "monthly", "quarterly"],
      review_status: ["pending", "approved", "rejected", "superseded"],
      source_type: ["official", "secondary", "human"],
      verification_status: ["unverified", "verified", "rejected", "stale"],
    },
  },
} as const
