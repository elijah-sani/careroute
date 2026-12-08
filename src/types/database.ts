export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ProviderCategory = "pharmacy" | "clinic" | "laboratory" | "hospital";
export type UrgencyLevel = "low" | "medium" | "high" | "emergency";
export type ChatStatus = "active" | "matched" | "visited" | "closed";
export type NotificationType =
  | "code_accessed"
  | "visit_closed"
  | "code_expiring"
  | "follow_up_due"
  | "escalation";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          blood_group: string | null;
          allergies: string[];
          medications: string[];
          past_conditions: string[];
          emergency_contact_name: string | null;
          emergency_contact_phone: string | null;
          profile_complete: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          blood_group?: string | null;
          allergies?: string[];
          medications?: string[];
          past_conditions?: string[];
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          profile_complete?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          blood_group?: string | null;
          allergies?: string[];
          medications?: string[];
          past_conditions?: string[];
          emergency_contact_name?: string | null;
          emergency_contact_phone?: string | null;
          profile_complete?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      providers: {
        Row: {
          id: string;
          user_id: string | null;
          name: string;
          category: ProviderCategory;
          services: string[];
          address: string;
          latitude: number;
          longitude: number;
          phone: string | null;
          whatsapp: string | null;
          opening_hours: Json;
          is_open: boolean;
          is_verified: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          name: string;
          category: ProviderCategory;
          services?: string[];
          address: string;
          latitude: number;
          longitude: number;
          phone?: string | null;
          whatsapp?: string | null;
          opening_hours?: Json;
          is_open?: boolean;
          is_verified?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          name?: string;
          category?: ProviderCategory;
          services?: string[];
          address?: string;
          latitude?: number;
          longitude?: number;
          phone?: string | null;
          whatsapp?: string | null;
          opening_hours?: Json;
          is_open?: boolean;
          is_verified?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      chat_sessions: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          complaint_summary: string | null;
          urgency_level: UrgencyLevel;
          suggested_service_tags: string[];
          status: ChatStatus;
          provider_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title?: string;
          complaint_summary?: string | null;
          urgency_level?: UrgencyLevel;
          suggested_service_tags?: string[];
          status?: ChatStatus;
          provider_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          complaint_summary?: string | null;
          urgency_level?: UrgencyLevel;
          suggested_service_tags?: string[];
          status?: ChatStatus;
          provider_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      chat_messages: {
        Row: {
          id: string;
          session_id: string;
          parent_message_id: string | null;
          role: "user" | "assistant" | "tool";
          content: string;
          audio_url: string | null;
          image_url: string | null;
          image_paths: string[];
          actions: Json;
          duration: string | null;
          volume_points: number[] | null;
          safety_warning: boolean;
          safety_message: string | null;
          safety_category: "none" | "medical_emergency" | "mental_health_crisis" | null;
          patient_safety_message: string | null;
          flagged: boolean;
          tool_calls: Json | null;
          tool_call_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          parent_message_id?: string | null;
          role: "user" | "assistant" | "tool";
          content: string;
          audio_url?: string | null;
          image_url?: string | null;
          duration?: string | null;
          volume_points?: number[] | null;
          safety_warning?: boolean;
          safety_message?: string | null;
          safety_category?: "none" | "medical_emergency" | "mental_health_crisis" | null;
          patient_safety_message?: string | null;
          flagged?: boolean;
          tool_calls?: Json | null;
          tool_call_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          session_id?: string;
          parent_message_id?: string | null;
          role?: "user" | "assistant" | "tool";
          content?: string;
          audio_url?: string | null;
          image_url?: string | null;
          duration?: string | null;
          volume_points?: number[] | null;
          safety_warning?: boolean;
          safety_message?: string | null;
          safety_category?: "none" | "medical_emergency" | "mental_health_crisis" | null;
          patient_safety_message?: string | null;
          flagged?: boolean;
          tool_calls?: Json | null;
          tool_call_id?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chat_messages_session_id_fkey";
            columns: ["session_id"];
            referencedRelation: "chat_sessions";
            referencedColumns: ["id"];
          }
        ];
      };
      reminders: {
        Row: {
          id: string;
          user_id: string;
          originating_message_id: string;
          reminder_text: string;
          time_schedule: string;
          user_enabled: boolean;
          branch_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          originating_message_id: string;
          reminder_text: string;
          time_schedule: string;
          user_enabled?: boolean;
          branch_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          originating_message_id?: string;
          reminder_text?: string;
          time_schedule?: string;
          user_enabled?: boolean;
          branch_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      access_codes: {
        Row: {
          id: string;
          user_id: string;
          session_id: string | null;
          provider_id: string | null;
          shared_summary: string | null;
          redeemed_at: string | null;
          code: string;
          expires_at: string;
          is_active: boolean;
          revoked_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          session_id?: string | null;
          provider_id?: string | null;
          code: string;
          expires_at: string;
          is_active?: boolean;
          revoked_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          session_id?: string | null;
          provider_id?: string | null;
          code?: string;
          expires_at?: string;
          is_active?: boolean;
          revoked_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      visit_records: {
        Row: {
          id: string;
          access_code_id: string | null;
          user_id: string;
          provider_id: string | null;
          session_id: string | null;
          assessment: string | null;
          diagnosis: string | null;
          treatment_given: string | null;
          follow_up_instructions: string | null;
          is_escalated: boolean;
          escalation_reason: string | null;
          escalation_type: string | null;
          recorded_at: string;
          closed_at: string | null;
        };
        Insert: {
          id?: string;
          access_code_id?: string | null;
          user_id: string;
          provider_id?: string | null;
          session_id?: string | null;
          assessment?: string | null;
          diagnosis?: string | null;
          treatment_given?: string | null;
          follow_up_instructions?: string | null;
          is_escalated?: boolean;
          escalation_reason?: string | null;
          escalation_type?: string | null;
          recorded_at?: string;
          closed_at?: string | null;
        };
        Update: {
          id?: string;
          access_code_id?: string | null;
          user_id?: string;
          provider_id?: string | null;
          session_id?: string | null;
          assessment?: string | null;
          diagnosis?: string | null;
          treatment_given?: string | null;
          follow_up_instructions?: string | null;
          is_escalated?: boolean;
          escalation_reason?: string | null;
          escalation_type?: string | null;
          recorded_at?: string;
          closed_at?: string | null;
        };
        Relationships: [];
      };
      prescribed_medications: {
        Row: {
          id: string;
          visit_record_id: string;
          user_id: string;
          provider_id: string | null;
          medication_name: string;
          dosage: string | null;
          frequency: string | null;
          duration: string | null;
          notes: string | null;
          prescribed_at: string;
        };
        Insert: {
          id?: string;
          visit_record_id: string;
          user_id: string;
          provider_id?: string | null;
          medication_name: string;
          dosage?: string | null;
          frequency?: string | null;
          duration?: string | null;
          notes?: string | null;
          prescribed_at?: string;
        };
        Update: {
          id?: string;
          visit_record_id?: string;
          user_id?: string;
          provider_id?: string | null;
          medication_name?: string;
          dosage?: string | null;
          frequency?: string | null;
          duration?: string | null;
          notes?: string | null;
          prescribed_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          user_id: string;
          type: NotificationType;
          title: string;
          body: string | null;
          is_read: boolean;
          related_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: NotificationType;
          title: string;
          body?: string | null;
          is_read?: boolean;
          related_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: NotificationType;
          title?: string;
          body?: string | null;
          is_read?: boolean;
          related_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      save_intake_turn: { Args: { patient: string; session_key: string; previous: string | null; payload: Json }; Returns: string };
      issue_care_code: { Args: { session_key: string; facility: string; summary: string; token: string }; Returns: string };
      redeem_care_code: { Args: { actor: string; token: string }; Returns: string };
      finish_care_visit: { Args: { actor: string; grant_id: string; details: Json }; Returns: string };
    };
    Enums: {
      provider_category: ProviderCategory;
      urgency_level: UrgencyLevel;
      chat_status: ChatStatus;
      notification_type: NotificationType;
    };
    CompositeTypes: Record<string, never>;
  };
}
