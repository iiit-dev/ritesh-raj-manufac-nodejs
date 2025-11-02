import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { Decimal, PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { z } from 'zod';
import { createProductSchema, updateProductSchema, querySchema } from './validation.js';
import { getPricingData, calculateFinalPrice } from './pricingService.js';

const router = Router();
const prisma = new PrismaClient();

// POST http://localhost:3000/products - Create a new product with validation and computed final_price
router.post('/products', async (req, res) => {
  try {
    const validatedData = createProductSchema.parse(req.body);

    let pricingData;
    try {
      pricingData = await getPricingData();
    } catch (error) {
      return res.status(502).json({
        error: 'pricing_unavailable',
        message: 'Unable to fetch pricing data after multiple retries',
      });
    }

    const finalPrice = calculateFinalPrice(Number(validatedData.baseCost), pricingData);

    const product = await prisma.product.create({
      data: {
        sku: validatedData.sku,
        name: validatedData.name,
        baseCost: new Decimal(validatedData.baseCost),
        currency: validatedData.currency,
        tags: validatedData.tags,
      },
    });

    return res.status(201).json({
      id: product.id,
      sku: product.sku,
      name: product.name,
      baseCost: Number(product.baseCost),
      currency: product.currency,
      tags: product.tags,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
      final_price: finalPrice,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.errors,
      });
    }

    if (error instanceof PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return res.status(400).json({
          error: 'SKU already exists',
          message: 'A product with this SKU already exists',
        });
      }
    }

    console.error('Error creating product:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred',
    });
  }
});

// GET /products/:id - Get a single product with computed final_price
router.get('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const uuidSchema = z.string().uuid();
    try {
      uuidSchema.parse(id);
    } catch {
      return res.status(400).json({
        error: 'Invalid ID format',
        message: 'ID must be a valid UUID',
      });
    }

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      return res.status(404).json({
        error: 'Product not found',
        message: `No product found with ID: ${id}`,
      });
    }

    let pricingData;
    try {
      pricingData = await getPricingData();
    } catch (error) {
      return res.status(502).json({
        error: 'pricing_unavailable',
        message: 'Unable to fetch pricing data after multiple retries',
      });
    }

    const finalPrice = calculateFinalPrice(Number(product.baseCost), pricingData);

    return res.status(200).json({
      id: product.id,
      sku: product.sku,
      name: product.name,
      baseCost: Number(product.baseCost),
      currency: product.currency,
      tags: product.tags,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
      final_price: finalPrice,
    });
  } catch (error) {
    console.error('Error fetching product:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred',
    });
  }
});

// GET /products - List products with pagination (no final_price)
router.get('/products', async (req, res) => {
  try {
    const query = querySchema.parse({
      limit: req.query.limit || '20',
      offset: req.query.offset || '0',
      q: req.query.q,
    });

    const where = query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: 'insensitive' } },
            { sku: { contains: query.q, mode: 'insensitive' } },
            { tags: { has: query.q } },
          ],
        }
      : {};

    const products = await prisma.product.findMany({
      where,
      skip: query.offset,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({
      data: products.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        baseCost: Number(product.baseCost),
        currency: product.currency,
        tags: product.tags,
        createdAt: product.createdAt.toISOString(),
        updatedAt: product.updatedAt.toISOString(),
      })),
      pagination: {
        limit: query.limit,
        offset: query.offset,
        count: products.length,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Invalid query parameters',
        details: error.errors,
      });
    }

    console.error('Error listing products:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred',
    });
  }
});

// PATCH /products/:id - Update a product with validation and computed final_price
router.patch('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const uuidSchema = z.string().uuid();
    try {
      uuidSchema.parse(id);
    } catch {
      return res.status(400).json({
        error: 'Invalid ID format',
        message: 'ID must be a valid UUID',
      });
    }

    const validatedData = updateProductSchema.parse(req.body);

    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return res.status(404).json({
        error: 'Product not found',
        message: `No product found with ID: ${id}`,
      });
    }

    const updateData = {};
    if (validatedData.sku !== undefined) updateData.sku = validatedData.sku;
    if (validatedData.name !== undefined) updateData.name = validatedData.name;
    if (validatedData.baseCost !== undefined) updateData.baseCost = new Decimal(validatedData.baseCost);
    if (validatedData.currency !== undefined) updateData.currency = validatedData.currency;
    if (validatedData.tags !== undefined) updateData.tags = validatedData.tags;

    const product = await prisma.product.update({
      where: { id },
      data: updateData,
    });

    let pricingData;
    try {
      pricingData = await getPricingData();
    } catch (error) {
      return res.status(502).json({
        error: 'pricing_unavailable',
        message: 'Unable to fetch pricing data after multiple retries',
      });
    }

    const finalPrice = calculateFinalPrice(Number(product.baseCost), pricingData);

    return res.status(200).json({
      id: product.id,
      sku: product.sku,
      name: product.name,
      baseCost: Number(product.baseCost),
      currency: product.currency,
      tags: product.tags,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
      final_price: finalPrice,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.errors,
      });
    }

    if (error instanceof PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return res.status(400).json({
          error: 'SKU already exists',
          message: 'A product with this SKU already exists',
        });
      }
    }

    console.error('Error updating product:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred',
    });
  }
});

// DELETE /products/:id - Delete a product
router.delete('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const uuidSchema = z.string().uuid();
    try {
      uuidSchema.parse(id);
    } catch {
      return res.status(400).json({
        error: 'Invalid ID format',
        message: 'ID must be a valid UUID',
      });
    }

    const existingProduct = await prisma.product.findUnique({
      where: { id },
    });

    if (!existingProduct) {
      return res.status(404).json({
        error: 'Product not found',
        message: `No product found with ID: ${id}`,
      });
    }

    await prisma.product.delete({
      where: { id },
    });

    return res.status(204).send();
  } catch (error) {
    console.error('Error deleting product:', error);
    return res.status(500).json({
      error: 'Internal server error',
      message: 'An unexpected error occurred',
    });
  }
});

export default router;


