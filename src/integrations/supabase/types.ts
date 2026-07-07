export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      ai_runs: {
        Row: {
          action: string;
          created_at: string;
          document_id: string | null;
          error: string | null;
          id: string;
          input: Json;
          latency_ms: number | null;
          model: string;
          operations: Json | null;
          output: Json | null;
          prompt_version: string | null;
          status: Database["public"]["Enums"]["ai_run_status"];
          tokens_input: number | null;
          tokens_output: number | null;
          user_id: string;
          workspace_id: string;
        };
        Insert: {
          action: string;
          created_at?: string;
          document_id?: string | null;
          error?: string | null;
          id?: string;
          input?: Json;
          latency_ms?: number | null;
          model: string;
          operations?: Json | null;
          output?: Json | null;
          prompt_version?: string | null;
          status?: Database["public"]["Enums"]["ai_run_status"];
          tokens_input?: number | null;
          tokens_output?: number | null;
          user_id: string;
          workspace_id: string;
        };
        Update: {
          action?: string;
          created_at?: string;
          document_id?: string | null;
          error?: string | null;
          id?: string;
          input?: Json;
          latency_ms?: number | null;
          model?: string;
          operations?: Json | null;
          output?: Json | null;
          prompt_version?: string | null;
          status?: Database["public"]["Enums"]["ai_run_status"];
          tokens_input?: number | null;
          tokens_output?: number | null;
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ai_runs_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "ai_runs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      canvas_scenes: {
        Row: {
          app_state_json: Json;
          document_id: string;
          files_json: Json;
          scene_json: Json;
          updated_at: string;
          updated_by: string | null;
          version: number;
          workspace_id: string;
        };
        Insert: {
          app_state_json?: Json;
          document_id: string;
          files_json?: Json;
          scene_json?: Json;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          workspace_id: string;
        };
        Update: {
          app_state_json?: Json;
          document_id?: string;
          files_json?: Json;
          scene_json?: Json;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "canvas_scenes_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: true;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "canvas_scenes_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      documents: {
        Row: {
          archived: boolean;
          created_at: string;
          created_by: string;
          icon: string | null;
          id: string;
          name: string;
          project_id: string;
          type: Database["public"]["Enums"]["document_type"];
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          created_by: string;
          icon?: string | null;
          id?: string;
          name: string;
          project_id: string;
          type?: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          created_by?: string;
          icon?: string | null;
          id?: string;
          name?: string;
          project_id?: string;
          type?: Database["public"]["Enums"]["document_type"];
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "documents_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "documents_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      page_documents: {
        Row: {
          content_json: Json;
          document_id: string;
          updated_at: string;
          updated_by: string | null;
          version: number;
          workspace_id: string;
        };
        Insert: {
          content_json?: Json;
          document_id: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          workspace_id: string;
        };
        Update: {
          content_json?: Json;
          document_id?: string;
          updated_at?: string;
          updated_by?: string | null;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "page_documents_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: true;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_documents_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      page_snapshots: {
        Row: {
          content_json: Json;
          created_at: string;
          created_by: string;
          document_id: string;
          id: string;
          label: string | null;
          workspace_id: string;
        };
        Insert: {
          content_json: Json;
          created_at?: string;
          created_by: string;
          document_id: string;
          id?: string;
          label?: string | null;
          workspace_id: string;
        };
        Update: {
          content_json?: Json;
          created_at?: string;
          created_by?: string;
          document_id?: string;
          id?: string;
          label?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "page_snapshots_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_snapshots_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_limits: {
        Row: {
          max_collaborators_per_project: number | null;
          max_shared_projects: number | null;
          plan: Database["public"]["Enums"]["billing_plan"];
          public_links_allowed: boolean;
          updated_at: string;
        };
        Insert: {
          max_collaborators_per_project?: number | null;
          max_shared_projects?: number | null;
          plan: Database["public"]["Enums"]["billing_plan"];
          public_links_allowed?: boolean;
          updated_at?: string;
        };
        Update: {
          max_collaborators_per_project?: number | null;
          max_shared_projects?: number | null;
          plan?: Database["public"]["Enums"]["billing_plan"];
          public_links_allowed?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_collaborators: {
        Row: {
          accepted_at: string | null;
          id: string;
          invited_at: string;
          invited_by: string;
          invited_email: string | null;
          project_id: string;
          role: Database["public"]["Enums"]["collaborator_role"];
          user_id: string | null;
          workspace_id: string;
        };
        Insert: {
          accepted_at?: string | null;
          id?: string;
          invited_at?: string;
          invited_by: string;
          invited_email?: string | null;
          project_id: string;
          role?: Database["public"]["Enums"]["collaborator_role"];
          user_id?: string | null;
          workspace_id: string;
        };
        Update: {
          accepted_at?: string | null;
          id?: string;
          invited_at?: string;
          invited_by?: string;
          invited_email?: string | null;
          project_id?: string;
          role?: Database["public"]["Enums"]["collaborator_role"];
          user_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_collaborators_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_collaborators_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      shares: {
        Row: {
          created_at: string;
          created_by: string;
          expires_at: string | null;
          id: string;
          invited_email: string | null;
          invited_user_id: string | null;
          password_hash: string | null;
          permission: Database["public"]["Enums"]["share_permission"];
          public_slug: string | null;
          resource_id: string;
          resource_type: Database["public"]["Enums"]["share_resource_type"];
          visibility: Database["public"]["Enums"]["share_visibility"];
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          expires_at?: string | null;
          id?: string;
          invited_email?: string | null;
          invited_user_id?: string | null;
          password_hash?: string | null;
          permission?: Database["public"]["Enums"]["share_permission"];
          public_slug?: string | null;
          resource_id: string;
          resource_type: Database["public"]["Enums"]["share_resource_type"];
          visibility?: Database["public"]["Enums"]["share_visibility"];
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          expires_at?: string | null;
          id?: string;
          invited_email?: string | null;
          invited_user_id?: string | null;
          password_hash?: string | null;
          permission?: Database["public"]["Enums"]["share_permission"];
          public_slug?: string | null;
          resource_id?: string;
          resource_type?: Database["public"]["Enums"]["share_resource_type"];
          visibility?: Database["public"]["Enums"]["share_visibility"];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shares_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      projects: {
        Row: {
          archived: boolean;
          created_at: string;
          created_by: string;
          description: string | null;
          id: string;
          name: string;
          updated_at: string;
          workspace_id: string;
        };
        Insert: {
          archived?: boolean;
          created_at?: string;
          created_by: string;
          description?: string | null;
          id?: string;
          name: string;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          archived?: boolean;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          id?: string;
          name?: string;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "projects_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      roadmap_edges: {
        Row: {
          created_at: string;
          document_id: string;
          id: string;
          label: string | null;
          source_node_id: string;
          target_node_id: string;
          type: Database["public"]["Enums"]["roadmap_edge_type"];
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          document_id: string;
          id?: string;
          label?: string | null;
          source_node_id: string;
          target_node_id: string;
          type?: Database["public"]["Enums"]["roadmap_edge_type"];
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          document_id?: string;
          id?: string;
          label?: string | null;
          source_node_id?: string;
          target_node_id?: string;
          type?: Database["public"]["Enums"]["roadmap_edge_type"];
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "roadmap_edges_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "roadmap_edges_source_node_id_fkey";
            columns: ["source_node_id"];
            isOneToOne: false;
            referencedRelation: "roadmap_nodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "roadmap_edges_target_node_id_fkey";
            columns: ["target_node_id"];
            isOneToOne: false;
            referencedRelation: "roadmap_nodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "roadmap_edges_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      roadmap_nodes: {
        Row: {
          ai_metadata: Json;
          body: Json;
          canvas_element_id: string | null;
          collapsed: boolean;
          created_at: string;
          created_by: string;
          difficulty: number | null;
          document_id: string;
          due_at: string | null;
          effort_unit: string | null;
          effort_value: number | null;
          height: number | null;
          id: string;
          locked: boolean;
          owner_id: string | null;
          parent_node_id: string | null;
          position_x: number;
          position_y: number;
          priority: number | null;
          progress_percent: number;
          start_at: string | null;
          status: Database["public"]["Enums"]["roadmap_node_status"];
          style: Json;
          summary: string | null;
          title: string;
          type: Database["public"]["Enums"]["roadmap_node_type"];
          updated_at: string;
          width: number | null;
          workspace_id: string;
        };
        Insert: {
          ai_metadata?: Json;
          body?: Json;
          canvas_element_id?: string | null;
          collapsed?: boolean;
          created_at?: string;
          created_by: string;
          difficulty?: number | null;
          document_id: string;
          due_at?: string | null;
          effort_unit?: string | null;
          effort_value?: number | null;
          height?: number | null;
          id?: string;
          locked?: boolean;
          owner_id?: string | null;
          parent_node_id?: string | null;
          position_x?: number;
          position_y?: number;
          priority?: number | null;
          progress_percent?: number;
          start_at?: string | null;
          status?: Database["public"]["Enums"]["roadmap_node_status"];
          style?: Json;
          summary?: string | null;
          title: string;
          type?: Database["public"]["Enums"]["roadmap_node_type"];
          updated_at?: string;
          width?: number | null;
          workspace_id: string;
        };
        Update: {
          ai_metadata?: Json;
          body?: Json;
          canvas_element_id?: string | null;
          collapsed?: boolean;
          created_at?: string;
          created_by?: string;
          difficulty?: number | null;
          document_id?: string;
          due_at?: string | null;
          effort_unit?: string | null;
          effort_value?: number | null;
          height?: number | null;
          id?: string;
          locked?: boolean;
          owner_id?: string | null;
          parent_node_id?: string | null;
          position_x?: number;
          position_y?: number;
          priority?: number | null;
          progress_percent?: number;
          start_at?: string | null;
          status?: Database["public"]["Enums"]["roadmap_node_status"];
          style?: Json;
          summary?: string | null;
          title?: string;
          type?: Database["public"]["Enums"]["roadmap_node_type"];
          updated_at?: string;
          width?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "roadmap_nodes_document_id_fkey";
            columns: ["document_id"];
            isOneToOne: false;
            referencedRelation: "documents";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "roadmap_nodes_parent_node_id_fkey";
            columns: ["parent_node_id"];
            isOneToOne: false;
            referencedRelation: "roadmap_nodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "roadmap_nodes_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      workspace_members: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["workspace_role"];
          user_id: string;
          workspace_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["workspace_role"];
          user_id: string;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["workspace_role"];
          user_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      workspaces: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          plan: Database["public"]["Enums"]["billing_plan"];
          slug: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          name: string;
          plan?: Database["public"]["Enums"]["billing_plan"];
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          name?: string;
          plan?: Database["public"]["Enums"]["billing_plan"];
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_admin_workspace: {
        Args: { _user_id: string; _workspace_id: string };
        Returns: boolean;
      };
      can_edit_workspace: {
        Args: { _user_id: string; _workspace_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      is_workspace_member: {
        Args: { _user_id: string; _workspace_id: string };
        Returns: boolean;
      };
      workspace_role_of: {
        Args: { _user_id: string; _workspace_id: string };
        Returns: Database["public"]["Enums"]["workspace_role"];
      };
    };
    Enums: {
      ai_run_status: "pending" | "success" | "error";
      app_role: "admin" | "user";
      billing_plan: "free" | "pro" | "team";
      collaborator_role: "editor" | "commenter" | "viewer";
      document_type: "canvas" | "roadmap" | "page" | "hybrid";
      roadmap_edge_type:
        | "prerequisite"
        | "next"
        | "parent_child"
        | "related"
        | "optional"
        | "alternative"
        | "blocks"
        | "supports";
      roadmap_node_status: "not_started" | "in_progress" | "blocked" | "complete" | "skipped";
      roadmap_node_type:
        "topic" | "skill" | "task" | "milestone" | "phase" | "checkpoint" | "resource" | "group";
      share_permission: "view" | "comment" | "edit";
      share_resource_type: "project" | "document" | "frame" | "node";
      share_visibility: "private" | "invite_only" | "public";
      workspace_role: "owner" | "admin" | "editor" | "commenter" | "viewer";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      ai_run_status: ["pending", "success", "error"],
      app_role: ["admin", "user"],
      billing_plan: ["free", "pro", "team"],
      collaborator_role: ["editor", "commenter", "viewer"],
      document_type: ["canvas", "roadmap", "page", "hybrid"],
      roadmap_edge_type: [
        "prerequisite",
        "next",
        "parent_child",
        "related",
        "optional",
        "alternative",
        "blocks",
        "supports",
      ],
      roadmap_node_status: ["not_started", "in_progress", "blocked", "complete", "skipped"],
      roadmap_node_type: [
        "topic",
        "skill",
        "task",
        "milestone",
        "phase",
        "checkpoint",
        "resource",
        "group",
      ],
      share_permission: ["view", "comment", "edit"],
      share_resource_type: ["project", "document", "frame", "node"],
      share_visibility: ["private", "invite_only", "public"],
      workspace_role: ["owner", "admin", "editor", "commenter", "viewer"],
    },
  },
} as const;
