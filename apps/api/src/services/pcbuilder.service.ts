import { ComponentCategory } from "@prisma/client";
import {
  BuilderPartInput,
  ComponentCategory as SharedCategory,
  evaluateBuildCompatibility,
  isCandidateCompatibleWithSelection,
} from "@pcforge/shared";
import { prisma } from "../prisma";
import { catalogService } from "./catalog.service";

export interface RawSelectionItem {
  variantId?: string;
  sku?: string;
  quantity?: number;
}

export const pcBuilderService = {
  async resolveSelectionParts(
    rawItems: RawSelectionItem[]
  ): Promise<{
    parts: Array<
      BuilderPartInput & {
        productName: string;
        variantName: string;
        brand: string;
        warrantyMonths: number;
        imageUrl: string | null;
      }
    >;
    unknownIdentifiers: string[];
  }> {
    if (!rawItems || rawItems.length === 0) {
      return { parts: [], unknownIdentifiers: [] };
    }

    const ids = rawItems
      .map((i) => i.variantId)
      .filter((v): v is string => Boolean(v));
    const skus = rawItems
      .map((i) => i.sku?.trim().toUpperCase())
      .filter((v): v is string => Boolean(v));

    const dbVariants = await prisma.productVariant.findMany({
      where: {
        isActive: true,
        OR: [
          ...(ids.length > 0 ? [{ id: { in: ids } }] : []),
          ...(skus.length > 0 ? [{ sku: { in: skus } }] : []),
        ],
      },
      include: {
        product: { include: { category: true } },
      },
    });

    const stockMap = await catalogService.getStockCountMap(
      dbVariants.map((v) => v.id)
    );

    const byId = new Map(dbVariants.map((v) => [v.id, v]));
    const bySku = new Map(dbVariants.map((v) => [v.sku.toUpperCase(), v]));

    const unknownIdentifiers: string[] = [];
    const parts: Array<
      BuilderPartInput & {
        productName: string;
        variantName: string;
        brand: string;
        warrantyMonths: number;
        imageUrl: string | null;
      }
    > = [];

    for (const reqItem of rawItems) {
      const qty = Math.max(1, Number(reqItem.quantity) || 1);
      const found =
        (reqItem.variantId ? byId.get(reqItem.variantId) : undefined) ||
        (reqItem.sku ? bySku.get(reqItem.sku.trim().toUpperCase()) : undefined);

      if (!found) {
        unknownIdentifiers.push(reqItem.sku || reqItem.variantId || "UNKNOWN");
        continue;
      }

      parts.push({
        variantId: found.id,
        sku: found.sku,
        name: `${found.product.name} (${found.variantName})`,
        productName: found.product.name,
        variantName: found.variantName,
        brand: found.product.brand,
        warrantyMonths: found.warrantyMonths,
        imageUrl: found.product.imageUrl,
        category: found.product.category.code as SharedCategory,
        price: found.price,
        quantity: qty,
        inStock: stockMap.get(found.id) || 0,
        specs: (found.specsJson as Record<string, unknown>) || {},
      });
    }

    return { parts, unknownIdentifiers };
  },

  async evaluateSelection(rawItems: RawSelectionItem[]) {
    const { parts, unknownIdentifiers } =
      await this.resolveSelectionParts(rawItems);
    const report = evaluateBuildCompatibility(parts);

    return {
      parts,
      unknownIdentifiers,
      report,
    };
  },

  async listCandidatesForSlot(input: {
    category: ComponentCategory;
    currentItems: RawSelectionItem[];
    onlyCompatible?: boolean;
    inStockOnly?: boolean;
  }) {
    const [{ parts: currentParts }, allCategoryVariants] = await Promise.all([
      this.resolveSelectionParts(input.currentItems),
      catalogService.listAllVariantsForBuilder(input.category),
    ]);

    const annotated = allCategoryVariants
      .map((v) => {
        const candidatePart: BuilderPartInput = {
          variantId: v.id,
          sku: v.sku,
          name: v.fullName,
          category: v.category as SharedCategory,
          price: v.price,
          quantity: 1,
          inStock: v.inStock,
          specs: v.specs,
        };

        const check = isCandidateCompatibleWithSelection(
          candidatePart,
          currentParts
        );

        return {
          ...v,
          compatible: check.compatible,
          blockingIssues: check.blockingIssues,
        };
      })
      .filter((v) => (!input.inStockOnly ? true : v.inStock > 0))
      .filter((v) => (!input.onlyCompatible ? true : v.compatible));

    return annotated;
  },
};
