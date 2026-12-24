import { describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { blankToNull, parseCount, parseMoney, slugify } from "@/lib/values";
import { assertImportSize, IMPORT_LIMIT, readBrandImportPayload } from "@/modules/cms/imports";
import { serializeBrand, serializeProduct } from "@/modules/cms/serializer";

describe("import payload validation", () => {
  it("rejects non-arrays, empty imports and oversized imports", () => {
    expect(() => assertImportSize({ rows: [] })).toThrowError(/JSON array/);
    expect(() => assertImportSize([])).toThrowError(/1 and 500/);
    expect(() => assertImportSize(new Array(IMPORT_LIMIT + 1).fill({}))).toThrowError(/1 and 500/);
    expect(() => assertImportSize(new Array(IMPORT_LIMIT).fill({}))).not.toThrow();
  });

  it("reads brands and appMap from the documented shape", () => {
    const payload = readBrandImportPayload({
      brands: [{ name: "Acme", app1: "a" }],
      appMap: { a: "acme.com", ignored: "" },
    });

    expect(payload.brands).toHaveLength(1);
    expect(payload.appMap).toEqual({ a: "acme.com" });
  });

  it("accepts items/rows aliases", () => {
    expect(readBrandImportPayload({ items: [{ name: "A" }] }).brands).toHaveLength(1);
    expect(readBrandImportPayload({ rows: [{ name: "A" }] }).brands).toHaveLength(1);
  });
});

describe("value normalisation", () => {
  it("converts empty strings to null and back", () => {
    expect(blankToNull("")).toBeNull();
    expect(blankToNull("   ")).toBeNull();
    expect(blankToNull(null)).toBeNull();
    expect(blankToNull(" x ")).toBe("x");
  });

  it("creates stable slugs", () => {
    expect(slugify("MS24694-S10 Hex Bolt")).toBe("ms24694-s10-hex-bolt");
    expect(slugify("Café / Déjà vu")).toBe("cafe-deja-vu");
    expect(slugify("---")).toBe("");
  });

  it("parses money and counts defensively", () => {
    expect(parseMoney("$1,234.50")).toBe(1234.5);
    expect(parseMoney("")).toBeNull();
    expect(parseMoney("not a price")).toBeNull();
    expect(parseCount("12")).toBe(12);
    expect(parseCount(-4)).toBe(0);
    expect(parseCount("abc")).toBe(0);
  });
});

function productRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "prod-01001",
    websiteId: "w1",
    categoryId: "c1",
    brandId: null,
    slug: "ms24694-s10",
    nsn: null,
    cage: "",
    partNumber: "MS24694-S10",
    description: "Hex bolt",
    shortDescription: null,
    recordDescription: null,
    displayTitle: null,
    fsg: null,
    fsc: null,
    type: null,
    typeSlug: null,
    manufacturer: null,
    condition: null,
    stockStatus: null,
    quantityAvailable: 4,
    unitPrice: { toString: () => "12.50" } as unknown as Prisma.Decimal,
    currency: "USD",
    datasheetUrl: null,
    datasheetPublicId: null,
    imageUrl: null,
    imagePublicId: null,
    keywords: null,
    crossReferences: [],
    tags: [],
    aliases: [],
    specifications: null,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    category: { id: "c1", name: "Fasteners", slug: "fasteners" },
    brand: null,
    ...overrides,
  } as unknown as Prisma.ProductGetPayload<{
    include: { category: true; brand: true };
  }>;
}

describe("serialisers", () => {
  it("maps products to numbers and empty strings", () => {
    const product = serializeProduct(productRow());

    expect(product.id).toBe("prod-01001");
    expect(product.unitPrice).toBe(12.5);
    expect(product.price).toBe(12.5);
    expect(product.stock).toBe(4);
    expect(product.name).toBe("Hex bolt");
    expect(product.categorySlug).toBe("fasteners");
    expect(product.nsn).toBe("");
    expect(product.imageUrl).toBe("");
    expect(product.brand).toBe("");
  });

  it("sums brand application counts and returns domains", () => {
    const brand = serializeBrand({
      id: "b1",
      name: "Acme",
      slug: "acme",
      group: null,
      description: null,
      categories: ["Fasteners"],
      aliases: [],
      websites: [
        {
          brandId: "b1",
          websiteId: "w1",
          count: 3,
          website: { id: "w1", domain: "one.example", isActive: true },
        },
        {
          brandId: "b1",
          websiteId: "w2",
          count: 4,
          website: { id: "w2", domain: "two.example", isActive: true },
        },
      ],
    });

    expect(brand.count).toBe(7);
    expect(brand.apps).toEqual(["one.example", "two.example"]);
    expect(brand.appCounts).toEqual({ "one.example": 3, "two.example": 4 });
    expect(brand.group).toBe("");
  });
});
