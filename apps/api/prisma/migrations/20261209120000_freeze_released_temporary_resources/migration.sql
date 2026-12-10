-- Freeze released temporary identities across every API path.
CREATE OR REPLACE FUNCTION prevent_released_temporary_resource_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  old_resource_id UUID;
  new_resource_id UUID;
BEGIN
  IF TG_TABLE_NAME = 'library_resources' THEN
    old_resource_id := OLD."id";
    new_resource_id := NEW."id";
  ELSIF TG_TABLE_NAME = 'chronicle_resource_bindings' THEN
    old_resource_id := OLD."resourceId";
    new_resource_id := NEW."resourceId";
  ELSE
    old_resource_id := OLD."entityId";
    new_resource_id := NEW."entityId";
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "temporary_resource_instances"
    WHERE "state" = 'RELEASED'
      AND ("resourceId" = old_resource_id OR "resourceId" = new_resource_id)
  ) THEN
    RAISE EXCEPTION 'TEMPORARY_RESOURCE_HISTORY_IMMUTABLE'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "library_resources_preserve_released_temporary"
BEFORE UPDATE OR DELETE ON "library_resources"
FOR EACH ROW EXECUTE FUNCTION prevent_released_temporary_resource_mutation();

CREATE TRIGGER "resource_bindings_preserve_released_temporary"
BEFORE UPDATE OR DELETE ON "chronicle_resource_bindings"
FOR EACH ROW EXECUTE FUNCTION prevent_released_temporary_resource_mutation();

CREATE TRIGGER "asset_images_preserve_released_temporary"
BEFORE UPDATE OR DELETE ON "chronicle_asset_images"
FOR EACH ROW EXECUTE FUNCTION prevent_released_temporary_resource_mutation();
