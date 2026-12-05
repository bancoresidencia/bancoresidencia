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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      ambassador_referrals: {
        Row: {
          commission_amount: number
          commission_percent: number
          confirmed_at: string
          created_at: string | null
          discount_applied: number
          id: string
          matures_at: string
          net_amount: number
          order_id: string | null
          plan_amount: number
          plan_id: string
          plan_name: string
          referral_code: string
          referred_user_id: string | null
          referrer_id: string | null
          retention_days: number
          status: string
          student_email_masked: string
          student_name: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          commission_amount: number
          commission_percent?: number
          confirmed_at?: string
          created_at?: string | null
          discount_applied?: number
          id?: string
          matures_at?: string
          net_amount: number
          order_id?: string | null
          plan_amount: number
          plan_id: string
          plan_name: string
          referral_code: string
          referred_user_id?: string | null
          referrer_id?: string | null
          retention_days?: number
          status?: string
          student_email_masked: string
          student_name: string
          updated_at?: string | null
        }
        Update: {
          commission_amount?: number
          commission_percent?: number
          confirmed_at?: string
          created_at?: string | null
          discount_applied?: number
          id?: string
          matures_at?: string
          net_amount?: number
          order_id?: string | null
          plan_amount?: number
          plan_id?: string
          plan_name?: string
          referral_code?: string
          referred_user_id?: string | null
          referrer_id?: string | null
          retention_days?: number
          status?: string
          student_email_masked?: string
          student_name?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ambassador_referrals_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          ip_address: string | null
          new_values: Json | null
          old_values: Json | null
          reason: string | null
          user_agent: string | null
          user_email: string | null
          user_id: string | null
          user_role: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          ip_address?: string | null
          new_values?: Json | null
          old_values?: Json | null
          reason?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_role?: string
        }
        Update: {
          action?: string
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          ip_address?: string | null
          new_values?: Json | null
          old_values?: Json | null
          reason?: string | null
          user_agent?: string | null
          user_email?: string | null
          user_id?: string | null
          user_role?: string
        }
        Relationships: []
      }
      focus_exam_analytics: {
        Row: {
          audit_hash: string | null
          audit_trail: Json | null
          banca_breakdown: NonNullable<Json>
          certified_at: string | null
          donut_slices: NonNullable<Json>
          focus: string
          focus_slug: string
          id: string
          last_recalculated_at: string | null
          needs_recalc: boolean
          specialty: string
          status: string
          theme: string
          timeframe_range: string
          top_traps: NonNullable<Json>
          total_questions: number
          version: number
        }
        ComputedFields: never
        Insert: {
          audit_hash?: string | null
          audit_trail?: Json | null
          banca_breakdown?: NonNullable<Json>
          certified_at?: string | null
          donut_slices?: NonNullable<Json>
          focus: string
          focus_slug: string
          id?: string
          last_recalculated_at?: string | null
          needs_recalc?: boolean
          specialty: string
          status?: string
          theme: string
          timeframe_range?: string
          top_traps?: NonNullable<Json>
          total_questions: number
          version?: number
        }
        Update: {
          audit_hash?: string | null
          audit_trail?: Json | null
          banca_breakdown?: NonNullable<Json>
          certified_at?: string | null
          donut_slices?: NonNullable<Json>
          focus?: string
          focus_slug?: string
          id?: string
          last_recalculated_at?: string | null
          needs_recalc?: boolean
          specialty?: string
          status?: string
          theme?: string
          timeframe_range?: string
          top_traps?: NonNullable<Json>
          total_questions?: number
          version?: number
        }
        Relationships: []
      }
      focus_exam_analytics_history: {
        Row: {
          analytics_id: string | null
          archived_at: string | null
          audit_hash: string | null
          donut_slices: NonNullable<Json>
          history_id: string
          reason_for_update: string | null
          total_questions: number
          version: number
        }
        ComputedFields: never
        Insert: {
          analytics_id?: string | null
          archived_at?: string | null
          audit_hash?: string | null
          donut_slices: NonNullable<Json>
          history_id?: string
          reason_for_update?: string | null
          total_questions: number
          version: number
        }
        Update: {
          analytics_id?: string | null
          archived_at?: string | null
          audit_hash?: string | null
          donut_slices?: NonNullable<Json>
          history_id?: string
          reason_for_update?: string | null
          total_questions?: number
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "focus_exam_analytics_history_analytics_id_fkey"
            columns: ["analytics_id"]
            isOneToOne: false
            referencedRelation: "focus_exam_analytics"
            referencedColumns: ["id"]
          },
        ]
      }
      guideline_cascade_queue: {
        Row: {
          affected_especialidade: string
          affected_focos: string[]
          affected_tema: string
          created_at: string
          guideline_id: string
          id: number
          previous_guideline_id: string | null
          processed_at: string | null
          status: string
          summary_of_changes: NonNullable<Json>
          target_artifacts: string[]
        }
        ComputedFields: never
        Insert: {
          affected_especialidade: string
          affected_focos?: string[]
          affected_tema: string
          created_at?: string
          guideline_id: string
          id?: number
          previous_guideline_id?: string | null
          processed_at?: string | null
          status?: string
          summary_of_changes?: NonNullable<Json>
          target_artifacts?: string[]
        }
        Update: {
          affected_especialidade?: string
          affected_focos?: string[]
          affected_tema?: string
          created_at?: string
          guideline_id?: string
          id?: number
          previous_guideline_id?: string | null
          processed_at?: string | null
          status?: string
          summary_of_changes?: NonNullable<Json>
          target_artifacts?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "guideline_cascade_queue_guideline_id_fkey"
            columns: ["guideline_id"]
            isOneToOne: false
            referencedRelation: "official_guidelines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guideline_cascade_queue_previous_guideline_id_fkey"
            columns: ["previous_guideline_id"]
            isOneToOne: false
            referencedRelation: "official_guidelines"
            referencedColumns: ["id"]
          },
        ]
      }
      guideline_taxonomy_coverage: {
        Row: {
          coverage_role: string
          created_at: string
          especialidade: string
          foco: string
          guideline_id: string
          id: number
          tema: string
        }
        ComputedFields: never
        Insert: {
          coverage_role?: string
          created_at?: string
          especialidade: string
          foco?: string
          guideline_id: string
          id?: number
          tema: string
        }
        Update: {
          coverage_role?: string
          created_at?: string
          especialidade?: string
          foco?: string
          guideline_id?: string
          id?: number
          tema?: string
        }
        Relationships: [
          {
            foreignKeyName: "guideline_taxonomy_coverage_guideline_id_fkey"
            columns: ["guideline_id"]
            isOneToOne: false
            referencedRelation: "official_guidelines"
            referencedColumns: ["id"]
          },
        ]
      }
      image_triage: {
        Row: {
          approved_images: NonNullable<Json>
          code: string | null
          created_at: string
          notes: string | null
          original_images: NonNullable<Json>
          question_id: string
          reviewed_at: string | null
          source_table: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_images?: NonNullable<Json>
          code?: string | null
          created_at?: string
          notes?: string | null
          original_images?: NonNullable<Json>
          question_id: string
          reviewed_at?: string | null
          source_table: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_images?: NonNullable<Json>
          code?: string | null
          created_at?: string
          notes?: string | null
          original_images?: NonNullable<Json>
          question_id?: string
          reviewed_at?: string | null
          source_table?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      league_integrity_audit_log: {
        Row: {
          admin_id: string
          created_at: string
          flag_id: string
          id: string
          new_status: string
          notes: string | null
          previous_status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          created_at?: string
          flag_id: string
          id?: string
          new_status: string
          notes?: string | null
          previous_status?: string | null
          user_id: string
        }
        Update: {
          admin_id?: string
          created_at?: string
          flag_id?: string
          id?: string
          new_status?: string
          notes?: string | null
          previous_status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_integrity_audit_log_flag_id_fkey"
            columns: ["flag_id"]
            isOneToOne: false
            referencedRelation: "league_integrity_flags"
            referencedColumns: ["id"]
          },
        ]
      }
      league_integrity_flags: {
        Row: {
          admin_notes: string | null
          auto_quarantined: boolean
          cooldown_until: string | null
          detected_at: string
          evidence: NonNullable<Json>
          id: string
          league_month: string
          reasons: NonNullable<Json>
          reviewed_at: string | null
          reviewed_by: string | null
          risk_score: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          auto_quarantined?: boolean
          cooldown_until?: string | null
          detected_at?: string
          evidence?: NonNullable<Json>
          id?: string
          league_month: string
          reasons?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_score?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          auto_quarantined?: boolean
          cooldown_until?: string | null
          detected_at?: string
          evidence?: NonNullable<Json>
          id?: string
          league_month?: string
          reasons?: NonNullable<Json>
          reviewed_at?: string | null
          reviewed_by?: string | null
          risk_score?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      league_monthly_snapshots: {
        Row: {
          closed_at: string
          component_b: number
          component_c: number
          component_p: number
          id: string
          league_month: string
          league_score: number
          league_tier: string
          percentile: number
          rank_position: number
          total_eligible: number
          user_id: string
          valid_month_answers: number
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          component_b?: number
          component_c?: number
          component_p?: number
          id?: string
          league_month: string
          league_score?: number
          league_tier: string
          percentile?: number
          rank_position: number
          total_eligible: number
          user_id: string
          valid_month_answers?: number
        }
        Update: {
          closed_at?: string
          component_b?: number
          component_c?: number
          component_p?: number
          id?: string
          league_month?: string
          league_score?: number
          league_tier?: string
          percentile?: number
          rank_position?: number
          total_eligible?: number
          user_id?: string
          valid_month_answers?: number
        }
        Relationships: []
      }
      legal_consents: {
        Row: {
          accepted_at: string
          accepted_ip: string | null
          id: string
          is_adult_or_supervised: boolean
          privacy_version: string
          terms_version: string
          user_agent: string | null
          user_email_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          accepted_ip?: string | null
          id?: string
          is_adult_or_supervised?: boolean
          privacy_version: string
          terms_version: string
          user_agent?: string | null
          user_email_hash: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          accepted_ip?: string | null
          id?: string
          is_adult_or_supervised?: boolean
          privacy_version?: string
          terms_version?: string
          user_agent?: string | null
          user_email_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      official_guidelines: {
        Row: {
          category: string
          checklist_id: string | null
          chunks_count: number
          clinical_diff_json: NonNullable<Json>
          covered_focos: string[]
          covered_temas: string[]
          created_at: string
          document_sha256: string | null
          doi: string | null
          edition_year: string
          especialidade: string
          foco: string | null
          has_ptbr_translation: boolean
          id: string
          images_count: number
          images_manifest: NonNullable<Json>
          is_current: boolean
          is_official_verified: boolean
          official_url: string
          organization: string
          original_language: string
          priority: string
          publication_date: string | null
          recommendations_count: number
          sections_count: number
          slug: string
          status: string
          storage_bucket: string
          storage_original_json_path: string | null
          storage_ptbr_json_path: string | null
          storage_source_pdf_path: string | null
          sub_subfoco: string | null
          subfoco: string | null
          supersedes_id: string | null
          tables_count: number
          tema: string
          title: string
          title_ptbr: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          checklist_id?: string | null
          chunks_count?: number
          clinical_diff_json?: NonNullable<Json>
          covered_focos?: string[]
          covered_temas?: string[]
          created_at?: string
          document_sha256?: string | null
          doi?: string | null
          edition_year: string
          especialidade: string
          foco?: string | null
          has_ptbr_translation?: boolean
          id: string
          images_count?: number
          images_manifest?: NonNullable<Json>
          is_current?: boolean
          is_official_verified?: boolean
          official_url: string
          organization: string
          original_language?: string
          priority?: string
          publication_date?: string | null
          recommendations_count?: number
          sections_count?: number
          slug: string
          status?: string
          storage_bucket?: string
          storage_original_json_path?: string | null
          storage_ptbr_json_path?: string | null
          storage_source_pdf_path?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          supersedes_id?: string | null
          tables_count?: number
          tema: string
          title: string
          title_ptbr: string
          updated_at?: string
        }
        Update: {
          category?: string
          checklist_id?: string | null
          chunks_count?: number
          clinical_diff_json?: NonNullable<Json>
          covered_focos?: string[]
          covered_temas?: string[]
          created_at?: string
          document_sha256?: string | null
          doi?: string | null
          edition_year?: string
          especialidade?: string
          foco?: string | null
          has_ptbr_translation?: boolean
          id?: string
          images_count?: number
          images_manifest?: NonNullable<Json>
          is_current?: boolean
          is_official_verified?: boolean
          official_url?: string
          organization?: string
          original_language?: string
          priority?: string
          publication_date?: string | null
          recommendations_count?: number
          sections_count?: number
          slug?: string
          status?: string
          storage_bucket?: string
          storage_original_json_path?: string | null
          storage_ptbr_json_path?: string | null
          storage_source_pdf_path?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          supersedes_id?: string | null
          tables_count?: number
          tema?: string
          title?: string
          title_ptbr?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "official_guidelines_supersedes_id_fkey"
            columns: ["supersedes_id"]
            isOneToOne: false
            referencedRelation: "official_guidelines"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          access_until: string | null
          amount: number
          approved_at: string | null
          created_at: string | null
          currency: string | null
          guarantee_expires_at: string | null
          id: string
          installments: number | null
          mp_order_id: string | null
          mp_payment_id: string | null
          payment_method: string | null
          plan_id: string
          plan_name: string
          qr_code: string | null
          qr_code_base64: string | null
          raw_data: Json | null
          refund_id: string | null
          refund_requested_at: string | null
          refunded_at: string | null
          status: string
          ticket_url: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          access_until?: string | null
          amount: number
          approved_at?: string | null
          created_at?: string | null
          currency?: string | null
          guarantee_expires_at?: string | null
          id?: string
          installments?: number | null
          mp_order_id?: string | null
          mp_payment_id?: string | null
          payment_method?: string | null
          plan_id: string
          plan_name: string
          qr_code?: string | null
          qr_code_base64?: string | null
          raw_data?: Json | null
          refund_id?: string | null
          refund_requested_at?: string | null
          refunded_at?: string | null
          status?: string
          ticket_url?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          access_until?: string | null
          amount?: number
          approved_at?: string | null
          created_at?: string | null
          currency?: string | null
          guarantee_expires_at?: string | null
          id?: string
          installments?: number | null
          mp_order_id?: string | null
          mp_payment_id?: string | null
          payment_method?: string | null
          plan_id?: string
          plan_name?: string
          qr_code?: string | null
          qr_code_base64?: string | null
          raw_data?: Json | null
          refund_id?: string | null
          refund_requested_at?: string | null
          refunded_at?: string | null
          status?: string
          ticket_url?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          accuracy_goal: number
          avatar_url: string | null
          college: string | null
          created_at: string | null
          daily_goal: number | null
          deleted_at: string | null
          deletion_cancel_token_hash: string | null
          deletion_scheduled_for: string | null
          email: string
          google_calendar_connected: boolean | null
          google_calendar_email: string | null
          google_calendar_last_sync: string | null
          graduation_year: number | null
          guarantee_expires_at: string | null
          id: string
          is_adult_or_supervised: boolean | null
          name: string
          phone: string | null
          preferences: Json | null
          public_profile_enabled: boolean
          ranking_opt_out: boolean
          referral_code: string | null
          referred_by_code: string | null
          role: string
          specialty_target: string | null
          state: string | null
          subscription_duration: string | null
          subscription_expires_at: string | null
          subscription_plan: string | null
          subscription_started_at: string | null
          subscription_status: string | null
          target_exam_date: string | null
          target_exam_name: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_goal?: number
          avatar_url?: string | null
          college?: string | null
          created_at?: string | null
          daily_goal?: number | null
          deleted_at?: string | null
          deletion_cancel_token_hash?: string | null
          deletion_scheduled_for?: string | null
          email: string
          google_calendar_connected?: boolean | null
          google_calendar_email?: string | null
          google_calendar_last_sync?: string | null
          graduation_year?: number | null
          guarantee_expires_at?: string | null
          id: string
          is_adult_or_supervised?: boolean | null
          name: string
          phone?: string | null
          preferences?: Json | null
          public_profile_enabled?: boolean
          ranking_opt_out?: boolean
          referral_code?: string | null
          referred_by_code?: string | null
          role?: string
          specialty_target?: string | null
          state?: string | null
          subscription_duration?: string | null
          subscription_expires_at?: string | null
          subscription_plan?: string | null
          subscription_started_at?: string | null
          subscription_status?: string | null
          target_exam_date?: string | null
          target_exam_name?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Update: {
          accuracy_goal?: number
          avatar_url?: string | null
          college?: string | null
          created_at?: string | null
          daily_goal?: number | null
          deleted_at?: string | null
          deletion_cancel_token_hash?: string | null
          deletion_scheduled_for?: string | null
          email?: string
          google_calendar_connected?: boolean | null
          google_calendar_email?: string | null
          google_calendar_last_sync?: string | null
          graduation_year?: number | null
          guarantee_expires_at?: string | null
          id?: string
          is_adult_or_supervised?: boolean | null
          name?: string
          phone?: string | null
          preferences?: Json | null
          public_profile_enabled?: boolean
          ranking_opt_out?: boolean
          referral_code?: string | null
          referred_by_code?: string | null
          role?: string
          specialty_target?: string | null
          state?: string | null
          subscription_duration?: string | null
          subscription_expires_at?: string | null
          subscription_plan?: string | null
          subscription_started_at?: string | null
          subscription_status?: string | null
          target_exam_date?: string | null
          target_exam_name?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string | null
          username?: string | null
        }
        Relationships: []
      }
      question_comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "question_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      question_comments: {
        Row: {
          content: string
          created_at: string
          id: string
          likes: number
          question_id: string
          user_avatar: string | null
          user_id: string | null
          user_name: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id: string
          likes?: number
          question_id: string
          user_avatar?: string | null
          user_id?: string | null
          user_name?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          likes?: number
          question_id?: string
          user_avatar?: string | null
          user_id?: string | null
          user_name?: string
        }
        Relationships: []
      }
      question_reports: {
        Row: {
          admin_notes: string | null
          created_at: string
          details: string | null
          id: string
          question_id: string
          reason: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_email: string | null
          user_id: string | null
          user_name: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          question_id: string
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          details?: string | null
          id?: string
          question_id?: string
          reason?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_email?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: []
      }
      questions: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: NonNullable<Json>
          statement: string
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: never
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: NonNullable<Json>
          statement: string
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: never
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: NonNullable<Json>
          statement?: string
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_direto: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          code: string | null
          commentary: string | null
          commentary_tier: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          modalidade: string | null
          options: Json | null
          programa_rplus: string | null
          statement: string
          study_gold_fingerprint: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement?: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_expansion_direto: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_expansion_r_plus: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_expansion_revalida: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_expansion_titulo_especialista: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_revalida: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          code: string | null
          commentary: string | null
          commentary_tier: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          modalidade: string | null
          options: Json | null
          programa_rplus: string | null
          statement: string
          study_gold_fingerprint: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement?: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_revalida_base: {
        Row: {
          banca: string | null
          code: string | null
          commentary: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement: string
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          commentary?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_rplus: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          code: string | null
          commentary: string | null
          commentary_tier: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          modalidade: string | null
          options: Json | null
          programa_rplus: string | null
          statement: string
          study_gold_fingerprint: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement?: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      questions_titulo: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          code: string | null
          commentary: string | null
          commentary_tier: string | null
          correct_answer: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          modalidade: string | null
          options: Json | null
          programa_rplus: string | null
          statement: string
          study_gold_fingerprint: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          banca_organizadora?: string | null
          code?: string | null
          commentary?: string | null
          commentary_tier?: string | null
          correct_answer?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          modalidade?: string | null
          options?: Json | null
          programa_rplus?: string | null
          statement?: string
          study_gold_fingerprint?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      rate_limit_counters: {
        Row: {
          count: number
          id: string
          reset_at: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          id: string
          reset_at: number
          updated_at?: string
        }
        Update: {
          count?: number
          id?: string
          reset_at?: number
          updated_at?: string
        }
        Relationships: []
      }
      student_question_ink: {
        Row: {
          attempt_number: number
          created_at: string
          document_id: string
          strokes: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempt_number?: number
          created_at?: string
          document_id: string
          strokes?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          attempt_number?: number
          created_at?: string
          document_id?: string
          strokes?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_answer_submissions: {
        Row: {
          answered_at: string
          attempt_id: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered_at: string
          attempt_id: string
          question_id: string
          user_id: string
        }
        Update: {
          answered_at?: string
          attempt_id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: []
      }
      study_materials: {
        Row: {
          book_markdown: string | null
          created_at: string
          focus: string
          focus_id: string | null
          focus_key: string | null
          guideline_badge: string | null
          has_book: boolean | null
          has_summary: boolean | null
          id: string
          inline_blocks: NonNullable<Json>
          key_points: Json | null
          last_updated_year: number | null
          linked_question_ids: string[]
          markdown_content: string
          order_index: number | null
          read_time_minutes: number | null
          recurrence_stats: Json | null
          slug: string | null
          specialty: string
          status: string
          summary_markdown: string | null
          summary_snippet: string | null
          theme: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          book_markdown?: string | null
          created_at?: string
          focus: string
          focus_id?: string | null
          focus_key?: string | null
          guideline_badge?: string | null
          has_book?: never
          has_summary?: never
          id: string
          inline_blocks?: NonNullable<Json>
          key_points?: Json | null
          last_updated_year?: number | null
          linked_question_ids?: string[]
          markdown_content: string
          order_index?: number | null
          read_time_minutes?: number | null
          recurrence_stats?: Json | null
          slug?: string | null
          specialty: string
          status?: string
          summary_markdown?: string | null
          summary_snippet?: string | null
          theme: string
          title: string
          updated_at?: string
        }
        Update: {
          book_markdown?: string | null
          created_at?: string
          focus?: string
          focus_id?: string | null
          focus_key?: string | null
          guideline_badge?: string | null
          has_book?: never
          has_summary?: never
          id?: string
          inline_blocks?: NonNullable<Json>
          key_points?: Json | null
          last_updated_year?: number | null
          linked_question_ids?: string[]
          markdown_content?: string
          order_index?: number | null
          read_time_minutes?: number | null
          recurrence_stats?: Json | null
          slug?: string | null
          specialty?: string
          status?: string
          summary_markdown?: string | null
          summary_snippet?: string | null
          theme?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      study_question_index: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          catalog_modality: string
          code: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gold_commentary: boolean
          has_image: boolean
          id: string
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          programa_rplus: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          banca_organizadora?: string | null
          catalog_modality: string
          code?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gold_commentary?: boolean
          has_image: boolean
          id: string
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          programa_rplus?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          banca_organizadora?: string | null
          catalog_modality?: string
          code?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gold_commentary?: boolean
          has_image?: boolean
          id?: string
          institution?: string | null
          is_anulada?: boolean | null
          macrorregiao?: string | null
          programa_rplus?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          year?: number | null
        }
        Relationships: []
      }
      user_answers: {
        Row: {
          answered_at: string
          attempts: Json | null
          banca: string | null
          difficulty: string | null
          error_reason: string | null
          first_answered_at: string | null
          first_is_correct: boolean | null
          foco: string | null
          id: string
          is_correct: boolean
          question_id: string
          reviewed_at: string | null
          selected_option: string | null
          specialty: string | null
          status_retrial: string | null
          student_notes: string | null
          subfoco: string | null
          tema: string | null
          time_spent_seconds: number | null
          user_id: string
          written_answer: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          answered_at?: string
          attempts?: Json | null
          banca?: string | null
          difficulty?: string | null
          error_reason?: string | null
          first_answered_at?: string | null
          first_is_correct?: boolean | null
          foco?: string | null
          id?: string
          is_correct?: boolean
          question_id: string
          reviewed_at?: string | null
          selected_option?: string | null
          specialty?: string | null
          status_retrial?: string | null
          student_notes?: string | null
          subfoco?: string | null
          tema?: string | null
          time_spent_seconds?: number | null
          user_id: string
          written_answer?: string | null
          year?: number | null
        }
        Update: {
          answered_at?: string
          attempts?: Json | null
          banca?: string | null
          difficulty?: string | null
          error_reason?: string | null
          first_answered_at?: string | null
          first_is_correct?: boolean | null
          foco?: string | null
          id?: string
          is_correct?: boolean
          question_id?: string
          reviewed_at?: string | null
          selected_option?: string | null
          specialty?: string | null
          status_retrial?: string | null
          student_notes?: string | null
          subfoco?: string | null
          tema?: string | null
          time_spent_seconds?: number | null
          user_id?: string
          written_answer?: string | null
          year?: number | null
        }
        Relationships: []
      }
      user_bookmarks: {
        Row: {
          bookmarked_at: string
          id: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bookmarked_at?: string
          id?: string
          question_id: string
          user_id: string
        }
        Update: {
          bookmarked_at?: string
          id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_calendar_integrations: {
        Row: {
          access_token: string | null
          account_email: string | null
          created_at: string | null
          ical_url: string | null
          id: string
          last_sync_at: string | null
          provider: string
          refresh_token: string | null
          scope: string | null
          sync_mode: string
          token_expires_at: string | null
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          account_email?: string | null
          created_at?: string | null
          ical_url?: string | null
          id?: string
          last_sync_at?: string | null
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          sync_mode?: string
          token_expires_at?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          account_email?: string | null
          created_at?: string | null
          ical_url?: string | null
          id?: string
          last_sync_at?: string | null
          provider?: string
          refresh_token?: string | null
          scope?: string | null
          sync_mode?: string
          token_expires_at?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_created_flashcards: {
        Row: {
          back: string
          comment: string | null
          created_at: string
          deck_id: string
          focus: string | null
          front: string
          id: string
          image_front_url: string | null
          image_url: string | null
          priority: string | null
          source_question_id: string | null
          specialty: string | null
          sub_subfocus: string | null
          subfocus: string | null
          theme: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back: string
          comment?: string | null
          created_at?: string
          deck_id?: string
          focus?: string | null
          front: string
          id: string
          image_front_url?: string | null
          image_url?: string | null
          priority?: string | null
          source_question_id?: string | null
          specialty?: string | null
          sub_subfocus?: string | null
          subfocus?: string | null
          theme?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          back?: string
          comment?: string | null
          created_at?: string
          deck_id?: string
          focus?: string | null
          front?: string
          id?: string
          image_front_url?: string | null
          image_url?: string | null
          priority?: string | null
          source_question_id?: string | null
          specialty?: string | null
          sub_subfocus?: string | null
          subfocus?: string | null
          theme?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_flashcard_daily_logs: {
        Row: {
          date: string
          duration_seconds: number
          feitos: number
          revisao: number
          total: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          date: string
          duration_seconds?: number
          feitos?: number
          revisao?: number
          total?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          date?: string
          duration_seconds?: number
          feitos?: number
          revisao?: number
          total?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_flashcard_decks: {
        Row: {
          card_ids: string[] | null
          config: NonNullable<Json>
          created_at: string
          deck_type: string
          description: string | null
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_ids?: string[] | null
          config?: NonNullable<Json>
          created_at?: string
          deck_type?: string
          description?: string | null
          id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          card_ids?: string[] | null
          config?: NonNullable<Json>
          created_at?: string
          deck_type?: string
          description?: string | null
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_flashcard_progress: {
        Row: {
          card_id: string
          difficulty: number | null
          ease_factor: number | null
          interval_days: number | null
          lapses: number | null
          last_reviewed_at: string | null
          next_review_date: string
          repetitions: number | null
          retrievability: number | null
          stability: number | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          difficulty?: number | null
          ease_factor?: number | null
          interval_days?: number | null
          lapses?: number | null
          last_reviewed_at?: string | null
          next_review_date?: string
          repetitions?: number | null
          retrievability?: number | null
          stability?: number | null
          state?: string
          user_id: string
        }
        Update: {
          card_id?: string
          difficulty?: number | null
          ease_factor?: number | null
          interval_days?: number | null
          lapses?: number | null
          last_reviewed_at?: string | null
          next_review_date?: string
          repetitions?: number | null
          retrievability?: number | null
          stability?: number | null
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      user_flashcard_reviews: {
        Row: {
          card_id: string
          duration_seconds: number | null
          id: string
          interval_days: number | null
          rating: string
          reviewed_at: string
          state_after: string | null
          state_before: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          duration_seconds?: number | null
          id?: string
          interval_days?: number | null
          rating: string
          reviewed_at?: string
          state_after?: string | null
          state_before?: string | null
          user_id: string
        }
        Update: {
          card_id?: string
          duration_seconds?: number | null
          id?: string
          interval_days?: number | null
          rating?: string
          reviewed_at?: string
          state_after?: string | null
          state_before?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_focus_progress: {
        Row: {
          created_at: string
          especialidade: string
          first_studied_at: string | null
          foco: string
          focus_key: string
          id: string
          is_studied: boolean
          last_reviewed_at: string | null
          next_review_date: string | null
          notes: string | null
          review_count: number
          tema: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          especialidade: string
          first_studied_at?: string | null
          foco: string
          focus_key: string
          id: string
          is_studied?: boolean
          last_reviewed_at?: string | null
          next_review_date?: string | null
          notes?: string | null
          review_count?: number
          tema: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          especialidade?: string
          first_studied_at?: string | null
          foco?: string
          focus_key?: string
          id?: string
          is_studied?: boolean
          last_reviewed_at?: string | null
          next_review_date?: string | null
          notes?: string | null
          review_count?: number
          tema?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_folders: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id: string
          name: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "user_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_lists: {
        Row: {
          completed_questions: number
          created_at: string
          filters: Json | null
          folder_id: string | null
          id: string
          in_progress: boolean
          last_studied_at: string | null
          progress_percentage: number
          question_ids: string[]
          title: string
          total_questions: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_questions?: number
          created_at?: string
          filters?: Json | null
          folder_id?: string | null
          id: string
          in_progress?: boolean
          last_studied_at?: string | null
          progress_percentage?: number
          question_ids?: string[]
          title: string
          total_questions?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_questions?: number
          created_at?: string
          filters?: Json | null
          folder_id?: string | null
          id?: string
          in_progress?: boolean
          last_studied_at?: string | null
          progress_percentage?: number
          question_ids?: string[]
          title?: string
          total_questions?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_lists_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "user_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      user_schedule_items: {
        Row: {
          completed_at: string | null
          created_at: string
          especialidade: string
          foco: string
          id: string
          is_completed: boolean
          item_type: string
          notes: string | null
          order_index: number
          schedule_id: string
          scheduled_date: string
          tema: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          especialidade: string
          foco: string
          id: string
          is_completed?: boolean
          item_type?: string
          notes?: string | null
          order_index?: number
          schedule_id: string
          scheduled_date: string
          tema: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          especialidade?: string
          foco?: string
          id?: string
          is_completed?: boolean
          item_type?: string
          notes?: string | null
          order_index?: number
          schedule_id?: string
          scheduled_date?: string
          tema?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_schedule_items_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "user_study_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      user_scheduled_tasks: {
        Row: {
          category: string
          created_at: string
          date: string
          description: string | null
          end_minutes: number
          end_time: string
          id: string
          is_calendar_task: boolean
          is_completed: boolean
          source: string
          start_minutes: number
          start_time: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          date: string
          description?: string | null
          end_minutes: number
          end_time: string
          id: string
          is_calendar_task?: boolean
          is_completed?: boolean
          source?: string
          start_minutes: number
          start_time: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          date?: string
          description?: string | null
          end_minutes?: number
          end_time?: string
          id?: string
          is_calendar_task?: boolean
          is_completed?: boolean
          source?: string
          start_minutes?: number
          start_time?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_study_highlights: {
        Row: {
          color: string
          created_at: string
          id: string
          material_id: string
          material_mode: string
          note: string | null
          prefix: string | null
          section_id: string | null
          style: string
          suffix: string | null
          text_quote: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          id: string
          material_id: string
          material_mode?: string
          note?: string | null
          prefix?: string | null
          section_id?: string | null
          style?: string
          suffix?: string | null
          text_quote: string
          updated_at?: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          material_id?: string
          material_mode?: string
          note?: string | null
          prefix?: string | null
          section_id?: string | null
          style?: string
          suffix?: string | null
          text_quote?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_study_progress: {
        Row: {
          focus_key: string | null
          is_completed: boolean | null
          last_mode: string
          last_read_at: string
          last_section_id: string | null
          material_completed: boolean
          material_completed_at: string | null
          material_id: string
          notes: string | null
          read_progress_pct: number
          read_time_minutes: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          focus_key?: string | null
          is_completed?: boolean | null
          last_mode?: string
          last_read_at?: string
          last_section_id?: string | null
          material_completed?: boolean
          material_completed_at?: string | null
          material_id: string
          notes?: string | null
          read_progress_pct?: number
          read_time_minutes?: number | null
          user_id: string
        }
        Update: {
          focus_key?: string | null
          is_completed?: boolean | null
          last_mode?: string
          last_read_at?: string
          last_section_id?: string | null
          material_completed?: boolean
          material_completed_at?: string | null
          material_id?: string
          notes?: string | null
          read_progress_pct?: number
          read_time_minutes?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_study_schedules: {
        Row: {
          auto_revision_intervals: NonNullable<Json>
          created_at: string
          daily_focus_target: number
          id: string
          is_active: boolean
          settings: NonNullable<Json>
          start_date: string
          target_exam: string | null
          target_exam_date: string | null
          title: string
          updated_at: string
          user_id: string
          weekly_study_days: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          auto_revision_intervals?: NonNullable<Json>
          created_at?: string
          daily_focus_target?: number
          id: string
          is_active?: boolean
          settings?: NonNullable<Json>
          start_date?: string
          target_exam?: string | null
          target_exam_date?: string | null
          title?: string
          updated_at?: string
          user_id: string
          weekly_study_days?: NonNullable<Json>
        }
        Update: {
          auto_revision_intervals?: NonNullable<Json>
          created_at?: string
          daily_focus_target?: number
          id?: string
          is_active?: boolean
          settings?: NonNullable<Json>
          start_date?: string
          target_exam?: string | null
          target_exam_date?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          weekly_study_days?: NonNullable<Json>
        }
        Relationships: []
      }
      user_study_sessions: {
        Row: {
          accuracy: number | null
          correct_count: number
          created_at: string
          duration_seconds: number
          end_time: string
          id: string
          incorrect_count: number
          notes: string | null
          questions_count: number
          session_source: string
          start_time: string
          study_type: string
          taxonomy: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accuracy?: number | null
          correct_count?: number
          created_at?: string
          duration_seconds?: number
          end_time: string
          id: string
          incorrect_count?: number
          notes?: string | null
          questions_count?: number
          session_source?: string
          start_time: string
          study_type?: string
          taxonomy?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          accuracy?: number | null
          correct_count?: number
          created_at?: string
          duration_seconds?: number
          end_time?: string
          id?: string
          incorrect_count?: number
          notes?: string | null
          questions_count?: number
          session_source?: string
          start_time?: string
          study_type?: string
          taxonomy?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      question_facets: {
        Row: {
          banca: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          is_anulada: boolean | null
          modalidade: string | null
          subfoco: string | null
          tema: string | null
          total_count: number | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      study_question_catalog: {
        Row: {
          banca: string | null
          banca_organizadora: string | null
          catalog_modality: string | null
          code: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          macrorregiao: string | null
          modalidade: string | null
          options: Json | null
          programa_rplus: string | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          year: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      view_questions_acesso_direto: {
        Row: {
          banca: string | null
          code: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      view_questions_all: {
        Row: {
          banca: string | null
          code: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      view_questions_revalida: {
        Row: {
          banca: string | null
          code: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      view_questions_rplus: {
        Row: {
          banca: string | null
          code: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
      view_questions_titulo: {
        Row: {
          banca: string | null
          code: string | null
          created_at: string | null
          difficulty: string | null
          especialidade: string | null
          foco: string | null
          has_gabarito: boolean | null
          id: string | null
          images: Json | null
          institution: string | null
          is_anulada: boolean | null
          modalidade: string | null
          options: Json | null
          statement: string | null
          sub_subfoco: string | null
          subfoco: string | null
          tema: string | null
          tipo_prova: string | null
          type: string | null
          updated_at: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Update: {
          banca?: string | null
          code?: string | null
          created_at?: string | null
          difficulty?: string | null
          especialidade?: string | null
          foco?: string | null
          has_gabarito?: boolean | null
          id?: string | null
          images?: Json | null
          institution?: string | null
          is_anulada?: boolean | null
          modalidade?: string | null
          options?: Json | null
          statement?: string | null
          sub_subfoco?: string | null
          subfoco?: string | null
          tema?: string | null
          tipo_prova?: string | null
          type?: string | null
          updated_at?: string | null
          year?: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_stage2_cleanup_shard: {
        Args: { p_id_max: string; p_id_min: string }
        Returns: Json
      }
      batch_update_taxonomy: { Args: { p_rows: Json }; Returns: number }
      classify_commentary_tier: {
        Args: {
          p_commentary: string
          p_has_gabarito?: boolean
          p_options?: Json
          p_type?: string
        }
        Returns: string
      }
      get_faceted_question_counts: {
        Args: {
          p_bancas?: string[]
          p_dificuldades?: string[]
          p_especialidades?: string[]
          p_modalidades?: string[]
          p_ocultar_anuladas?: boolean
          p_status?: string
          p_tipos?: string[]
          p_ultimos_5_anos?: boolean
          p_user_id?: string
          p_years?: number[]
        }
        Returns: Json
      }
      get_leaderboard: {
        Args: {
          p_banca?: string
          p_institution?: string
          p_limit?: number
          p_modalidade?: string
          p_offset?: number
        }
        Returns: {
          accuracy_percentage: number
          adjusted_score: number
          banca_foco: string
          candidate_id: string
          college: string
          formatted_percentile: string
          is_current_user: boolean
          is_official: boolean
          percentile: number
          rank: number
          ranking_status: string
          specialty_target: string
          student_name: string
          total_answered: number
          total_correct: number
          updated_at: string
        }[]
      }
      get_questions_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_approved_study_question: {
        Args: {
          annulled: boolean
          answer: string
          approval: string
          commentary: string
          has_answer: boolean
          tier: string
        }
        Returns: boolean
      }
      is_curator_or_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_gold_standard_commentary:
        | { Args: { p_commentary: string; p_options?: Json }; Returns: boolean }
        | {
            Args: {
              p_commentary: string
              p_has_gabarito: boolean
              p_options: Json
              p_type: string
            }
            Returns: boolean
          }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      persist_study_answer: {
        Args: {
          p_answer: Json
          p_attempt_id: string
          p_daily_limit?: number
          p_question_id: string
          p_student_id: string
        }
        Returns: Json
      }
      purge_user_personal_data: { Args: { p_user_id: string }; Returns: Json }
      query_study_questions: {
        Args: {
          p_filters?: Json
          p_mode?: string
          p_page?: number
          p_size?: number
        }
        Returns: Json
      }
      rate_limit_cleanup: { Args: Record<PropertyKey, never>; Returns: number }
      rate_limit_increment: {
        Args: { p_id: string; p_window_s: number }
        Returns: number
      }
      rate_limit_increment_by: {
        Args: { p_delta?: number; p_id: string; p_window_s: number }
        Returns: number
      }
      record_checkout_commission: {
        Args: {
          p_code: string
          p_days: number
          p_order: string
          p_original: number
          p_percent: number
        }
        Returns: undefined
      }
      refresh_question_facets: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      request_ambassador_withdrawal_atomic: {
        Args: {
          p_amount: number
          p_min_sales?: number
          p_pix_key: string
          p_pix_key_type: string
          p_user_id: string
        }
        Returns: Json
      }
      settle_checkout_order: {
        Args: {
          p_amount: number
          p_approved: string
          p_days: number
          p_order: string
          p_payment: string
          p_plan: string
          p_status: string
          p_user: string
        }
        Returns: boolean
      }
      stage_study_gold_approvals: {
        Args: { p_candidates: Json; p_modality: string }
        Returns: {
          question_id: string
          result: string
        }[]
      }
      study_gold_fingerprint: {
        Args: { annulled: boolean; answer: string; commentary: string }
        Returns: string
      }
      toggle_question_comment_like: {
        Args: { p_comment_id: string }
        Returns: Json
      }
      unpack_legacy_json_options: {
        Args: { p_alt_comments: Json; p_options: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
