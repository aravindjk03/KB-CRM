import { z } from "zod";
import { httpUrl } from "@/lib/validators";

// Base shape WITHOUT defaults, so partial updates never reset untouched fields.
const propertyBase = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().max(5000).nullable().optional(),
  listingType: z.enum(["SALE", "RENT"]),
  propertyType: z.string().trim().max(40),
  status: z.enum(["AVAILABLE", "ON_HOLD", "SOLD", "RENTED", "DRAFT"]),
  price: z.coerce.number().int().positive(),
  areaSqft: z.coerce.number().int().positive().nullable().optional(),
  bedrooms: z.coerce.number().int().min(0).max(50).nullable().optional(),
  bathrooms: z.coerce.number().int().min(0).max(50).nullable().optional(),
  locality: z.string().trim().min(1).max(120),
  city: z.string().trim().min(1).max(80),
  address: z.string().max(300).nullable().optional(),
  latitude: z.coerce.number().nullable().optional(),
  longitude: z.coerce.number().nullable().optional(),
  amenities: z.array(z.string().trim().max(60)).max(40),
  images: z.array(httpUrl).max(30),
  brochureUrl: httpUrl.nullable().optional().or(z.literal("")),
  tourUrl: httpUrl.nullable().optional().or(z.literal("")),
  ownerId: z.string().nullable().optional(),
});

/** Create: defaults applied. */
export const propertyInput = propertyBase.extend({
  listingType: propertyBase.shape.listingType.default("SALE"),
  propertyType: propertyBase.shape.propertyType.default("apartment"),
  status: propertyBase.shape.status.default("AVAILABLE"),
  amenities: propertyBase.shape.amenities.default([]),
  images: propertyBase.shape.images.default([]),
});

/** Update: only the fields that were sent. */
export const propertyPatch = propertyBase.partial();
