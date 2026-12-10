-- Keep historical visibility and narrative links attached to released identities.
-- New associations are rejected too: released identities must not bleed into later context.
CREATE OR REPLACE FUNCTION prevent_released_temporary_resource_link_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_row JSONB := '{}'::jsonb;
  new_row JSONB := '{}'::jsonb;
  old_resource_id TEXT;
  new_resource_id TEXT;
  old_binding_id TEXT;
  new_binding_id TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN old_row := to_jsonb(OLD); END IF;
  IF TG_OP <> 'DELETE' THEN new_row := to_jsonb(NEW); END IF;

  old_resource_id := COALESCE(old_row ->> 'resourceId', old_row ->> 'linkedResourceId');
  new_resource_id := COALESCE(new_row ->> 'resourceId', new_row ->> 'linkedResourceId');
  old_binding_id := old_row ->> 'bindingId';
  new_binding_id := new_row ->> 'bindingId';

  IF EXISTS (
    SELECT 1
    FROM "temporary_resource_instances" i
    WHERE i."state" = 'RELEASED'
      AND (
        (old_resource_id IS NOT NULL AND i."resourceId"::text = old_resource_id)
        OR (new_resource_id IS NOT NULL AND i."resourceId"::text = new_resource_id)
        OR EXISTS (
          SELECT 1
          FROM "chronicle_resource_bindings" b
          WHERE b."resourceId" = i."resourceId"
            AND b."id"::text IN (old_binding_id, new_binding_id)
        )
      )
  ) THEN
    RAISE EXCEPTION 'TEMPORARY_RESOURCE_HISTORY_LINK_IMMUTABLE'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'chronicle_resource_audiences',
    'director_scene_resources',
    'chronicle_session_resource_links',
    'chronicle_story_resource_links',
    'chronicle_maps',
    'chronicle_map_markers',
    'chronicle_map_requests'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER released_temporary_link_guard BEFORE INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION prevent_released_temporary_resource_link_mutation()',
      table_name
    );
  END LOOP;
END;
$$;
