import request from "supertest";
import { createApp } from "../src/app";
import { apiDocs } from "../src/docs/apiDocs";
import { openApiDocument } from "../src/docs/openapi";
import { MemoryEmailService } from "../src/services/email";

describe("OpenAPI and Scalar documentation", () => {
  it("serves the OpenAPI document and the metrics guide", async () => {
    const app = createApp(new MemoryEmailService());
    const specification = await request(app).get("/openapi.json").expect(200);

    expect(specification.body.openapi).toBe("3.1.0");
    expect(specification.body.paths["/api/admin/metrics/pipeline"].get).toBeDefined();
    expect(specification.body.paths["/api/student/metrics"].get).toBeDefined();
    expect(specification.body.paths["/api/admin/institution-proposals/{id}/approve"].patch).toBeDefined();

    const expectedPaths = new Set(
      apiDocs
        .filter((doc) => doc.method !== "WS")
        .map((doc) => doc.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}")),
    );
    expect(Object.keys(openApiDocument.paths).sort()).toEqual([...expectedPaths].sort());

    await request(app)
      .get("/docs/guides/dashboard-metrics-contract.md")
      .expect(200)
      .expect("Content-Type", /text\/markdown/);
  });

});
