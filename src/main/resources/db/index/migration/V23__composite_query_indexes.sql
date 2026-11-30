-- Align composite indexes with the keys used by paginated queries and nested lookups.
create index idx_class_defs_by_mod_id on class_defs (mod, id);
create index idx_tags_by_mod_tag_entry on tags (mod, tag, entry) include (replace);
create index idx_recipes_by_mod_name on recipes (mod, name);
create index idx_data_files_by_mod_path on data_files (mod, path);
create index idx_enum_extensions_by_mod_enum_name on enum_extensions (mod, enum, name);
create index idx_data_maps_by_mod_data_map_key on data_maps (mod, data_map, key) include (value, replace);

-- These single-column indexes are covered by the leftmost column(s) of the composites above.
drop index idx_class_defs;
drop index idx_tags_by_mod;
drop index idx_recipes_by_mod;
drop index idx_data_files_by_mod;
drop index idx_enum_extensions_by_mod;
drop index idx_data_maps_by_mod;

-- The primary and unique indexes already support lookups by these leading columns.
drop index idx_parents_by_class;
drop index idx_methods_by_cls;
drop index idx_fields_by_cls;

-- Additional indexes for mods that match GraphQL filters.
create index idx_mods_by_name on mods (name);
create index idx_mods_by_curseforge_project_id on mods (curseforge_project_id) where curseforge_project_id is not null;
create index idx_mods_by_modrinth_project_id on mods (modrinth_project_id) where modrinth_project_id is not null;
create index idx_mods_by_maven_coordinates on mods (maven_coordinates) where maven_coordinates is not null;

create index idx_known_files_by_mod on known_files (mod) include (sha1);

-- Including the value might help speed up annotation queries.
create index idx_class_annotations_by_owner_annotation on class_annotations(owner, annotation) include (value);
create index idx_field_annotations_by_owner_annotation on field_annotations(owner, annotation) include (value);
create index idx_method_annotations_by_owner_annotation on method_annotations(owner, annotation) include (value);

-- Now covered by the leading columns of the indexes above.
drop index idx_class_annotations_by_owner;
drop index idx_field_annotations_by_owner;
drop index idx_method_annotations_by_owner;
