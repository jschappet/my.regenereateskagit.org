export interface Revision {draft_id:number;document_id:string;revision_id:string;previous_revision_id:string|null;revision_number:number;saved_at:string;saved_by:number|null;change_kind:string;schema_version:number;restored_from_revision_id?:string|null}
export interface Target {document_id?:string;entity_id?:string;url?:string;path?:string;title?:string;target_revision_id?:string;viewer_id?:string;[key:string]:unknown}
export interface Link {relation:string;targets:Target[];[key:string]:unknown}
export interface Draft {id:number;doc_type:string;title:string;description?:string|null;author?:string|null;body_md:string;tags?:string|null;explicit_tags?:string[];tag_names?:string[];status:string;submitted_by:number;meta:Record<string,any>&{links?:Link[]};details?:string|null;revision:Revision;[key:string]:unknown}
export interface Profile {authenticated:boolean;user:{id:number;display_name?:string|null;email?:string|null}|null;roles:string[];preview?:boolean}
export interface Graph {feedback_counts?:Record<string,number>;nodes:{id:string;title:string;node_type:string;revision_id?:string}[];edges:{id:string;from:string;to:string;relation:string}[];references:{source:string;relation:string;target:Target}[];work:WorkEvent[]}
export type DraftPayload=Pick<Draft,'doc_type'|'title'|'body_md'|'meta'> & {tags?:string;description?:string|null;details?:string|null;author?:string|null;document_id?:string};

export interface WorkEvent {
 id:string;
 timestamp:string;
 notes?:string|null;
 quantity_value:number;
 quantity_unit:string;
 to_entity:string;
 details?:{activity?:string|null;details?:{duration_minutes?:number;enter_id?:number;organization?:string;contact?:string}|null};
}
