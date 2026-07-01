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
          messages: Json;
          complaint_summary: string | null;
          urgency_level: UrgencyLevel;
          suggested_service_tags: string[];
          status: ChatStatus;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          messages?: Json;
          complaint_summary?: string | null;
          urgency_level?: UrgencyLevel;
          suggested_service_tags?: string[];
          status?: ChatStatus;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          messages?: Json;
          complaint_summary?: string | null;
          urgency_level?: UrgencyLevel;
          suggested_service_tags?: string[];
          status?: ChatStatus;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      access_codes: {
        Row: {
          id: string;
          user_id: string;
          session_id: string | null;
          provider_id: string | null;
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
    Functions: Record<string, never>;
    Enums: {
      provider_category: ProviderCategory;
      urgency_level: UrgencyLevel;
      chat_status: ChatStatus;
      notification_type: NotificationType;
    };
    CompositeTypes: Record<string, never>;
  };
}
