import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bestItemImageUrl, mlImageUrlForSize, toMlListingThumbnailUrl } from "../item-image";
import type { ItemBody } from "@/lib/mercadolibre/types";

function item(overrides: Partial<ItemBody> = {}): ItemBody {
  return { id: "MLB1", title: "Item", status: "active", ...overrides } as ItemBody;
}

describe("bestItemImageUrl", () => {
  it("prefers pictures[0].secure_url", () => {
    const it1 = item({
      pictures: [{ secure_url: "https://secure/1.jpg", url: "http://plain/1.jpg" }],
      secure_thumbnail: "https://thumb/1.jpg",
      thumbnail: "http://thumb/1.jpg",
    } as Partial<ItemBody>);
    assert.equal(bestItemImageUrl(it1), "https://secure/1.jpg");
  });

  it("falls back to pictures[0].url when secure_url is missing", () => {
    const it1 = item({
      pictures: [{ url: "http://plain/1.jpg" }],
    } as Partial<ItemBody>);
    assert.equal(bestItemImageUrl(it1), "http://plain/1.jpg");
  });

  it("falls back to secure_thumbnail when there are no pictures", () => {
    const it1 = item({ secure_thumbnail: "https://thumb/1.jpg" } as Partial<ItemBody>);
    assert.equal(bestItemImageUrl(it1), "https://thumb/1.jpg");
  });

  it("falls back to thumbnail as last resort", () => {
    const it1 = item({ thumbnail: "http://thumb/1.jpg" } as Partial<ItemBody>);
    assert.equal(bestItemImageUrl(it1), "http://thumb/1.jpg");
  });

  it("returns undefined when nothing is available", () => {
    assert.equal(bestItemImageUrl(item()), undefined);
  });

  it("rewrites ML original/full suffixes to -I for table thumbs", () => {
    assert.equal(
      toMlListingThumbnailUrl("https://http2.mlstatic.com/D_NQ_NP_2X_601234-MLB1-F.webp"),
      "https://http2.mlstatic.com/D_NQ_NP_2X_601234-MLB1-I.webp",
    );
    assert.equal(
      toMlListingThumbnailUrl("https://http2.mlstatic.com/photo-O.jpg?v=1"),
      "https://http2.mlstatic.com/photo-I.jpg?v=1",
    );
  });

  it("leaves non-ML URLs unchanged", () => {
    assert.equal(toMlListingThumbnailUrl("https://cdn.example.com/photo-O.jpg"), "https://cdn.example.com/photo-O.jpg");
  });

  it("skips an empty pictures array", () => {
    const it1 = item({
      pictures: [],
      thumbnail: "http://thumb/1.jpg",
    } as Partial<ItemBody>);
    assert.equal(bestItemImageUrl(it1), "http://thumb/1.jpg");
  });
});

describe("mlImageUrlForSize", () => {
  it("asks for the large photo even when only the 90px one was saved", () => {
    assert.equal(
      mlImageUrlForSize("https://http2.mlstatic.com/D_601234-MLA1_112025-I.jpg", "large"),
      "https://http2.mlstatic.com/D_601234-MLA1_112025-F.webp",
    );
  });

  it("asks for a light photo in lists, always in https", () => {
    assert.equal(
      mlImageUrlForSize("http://http2.mlstatic.com/D_601234-MLA1_112025-O.webp", "small"),
      "https://http2.mlstatic.com/D_601234-MLA1_112025-V.webp",
    );
  });

  it("leaves photos from other hosts alone", () => {
    const url = "https://cdn.example.com/photo-O.jpg";
    assert.equal(mlImageUrlForSize(url, "large"), url);
  });
});
