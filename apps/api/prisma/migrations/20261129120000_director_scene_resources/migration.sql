CREATE TABLE "director_scene_resources" (
    "sceneId" UUID NOT NULL REFERENCES "chronicle_session_scenes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "bindingId" UUID NOT NULL REFERENCES "chronicle_resource_bindings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "director_scene_resources_pkey" PRIMARY KEY ("sceneId", "bindingId")
);
CREATE INDEX "director_scene_resources_bindingId_idx" ON "director_scene_resources"("bindingId");
