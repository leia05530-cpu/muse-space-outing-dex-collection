import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const photoInput = z
  .union([
    z.object({
      dataBase64: z.string().min(1).max(6_000_000),
      mimeType: z.string().max(60),
    }),
    z.null(),
  ])
  .optional();

const lat = z.number().min(-90).max(90).nullable().optional();
const lng = z.number().min(-180).max(180).nullable().optional();
const dateStr = z.string().max(10).regex(/^(\d{4}-\d{2}-\d{2})?$/, "日期格式应为 YYYY-MM-DD").default("");

const memorialShape = z.object({
  id: z.number(),
  title: z.string(),
  date: z.string(),
  place: z.string(),
  mood: z.string(),
  companions: z.string(),
  note: z.string(),
  photoUrl: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  favorite: z.boolean(),
  isExample: z.boolean(),
});
const dexShape = z.object({
  id: z.number(),
  name: z.string(),
  category: z.string(),
  rarity: z.string(),
  status: z.enum(["collected", "wishlist"]),
  place: z.string(),
  date: z.string(),
  features: z.string(),
  note: z.string(),
  photoUrl: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  isExample: z.boolean(),
});
const stampShape = z.object({
  id: z.number(),
  name: z.string(),
  kind: z.string(),
  place: z.string(),
  collected: z.boolean(),
  date: z.string(),
  note: z.string(),
  targetPhotoUrl: z.string().nullable(),
  actualPhotoUrl: z.string().nullable(),
  lat: z.number().nullable(),
  lng: z.number().nullable(),
  isExample: z.boolean(),
});

async function urlFor(ctx: Ctx, key: string | null): Promise<string | null> {
  if (!key) return null;
  try {
    return await ctx.blobs.getUrl(key);
  } catch {
    return null;
  }
}

async function storePhoto(
  ctx: Ctx,
  photo: { dataBase64: string; mimeType: string } | null | undefined,
  existing: string | null,
): Promise<string | null> {
  if (photo === undefined) return existing;
  if (photo === null) {
    if (existing) await ctx.blobs.delete(existing).catch(() => undefined);
    return null;
  }
  const mime = ["image/jpeg", "image/png", "image/webp"].includes(photo.mimeType)
    ? photo.mimeType
    : "image/jpeg";
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const binary = atob(photo.dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const key = `photos/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
  await ctx.blobs.put(key, bytes, { contentType: mime });
  if (existing && existing !== key) await ctx.blobs.delete(existing).catch(() => undefined);
  return key;
}

function daysAgo(n: number): string {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().slice(0, 10);
}

async function ensureSeed(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.id, 1));
  if (rows[0]?.seeded) return;
  if (!rows[0]) {
    await db.insert(schema.settings).values({ id: 1, seeded: 1 });
  } else {
    await db.update(schema.settings).set({ seeded: 1 }).where(eq(schema.settings.id, 1));
  }
  await db.insert(schema.memorials).values([
    {
      title: "示例 · 河边野餐的下午",
      date: daysAgo(6),
      place: "示例地点 · 河边公园",
      mood: "治愈",
      companions: "朋友",
      note: "这是示例条目，看看格式就可以删掉。换上你自己的照片、地点和心情。",
      isExample: 1,
      favorite: 1,
    },
    {
      title: "示例 · 第一次登顶",
      date: daysAgo(20),
      place: "示例地点 · 城郊小山",
      mood: "兴奋",
      companions: "",
      note: "风很大，云在脚下。示例条目可一键清空。",
      isExample: 1,
    },
  ]);
  await db.insert(schema.dexEntries).values([
    {
      name: "示例 · 银杏",
      category: "植物",
      rarity: "常见",
      status: "collected",
      place: "示例地点 · 河边公园",
      date: daysAgo(6),
      features: "扇形叶，秋天变金黄",
      note: "示例条目：手动收录你遇见的动植物，附上照片和特征。",
      isExample: 1,
    },
    {
      name: "示例 · 白鹭",
      category: "鸟类",
      rarity: "少见",
      status: "collected",
      place: "示例地点 · 湿地栈道",
      date: daysAgo(13),
      features: "通体雪白，长腿长喙",
      note: "在浅水边站了很久才起飞。",
      isExample: 1,
    },
    {
      name: "示例 · 萤火虫",
      category: "昆虫",
      rarity: "稀有",
      status: "wishlist",
      place: "",
      date: "",
      features: "夏夜发光",
      note: "想找清单里的示例：还没遇见，先记下来。",
      isExample: 1,
    },
  ]);
  await db.insert(schema.stamps).values([
    {
      name: "示例 · 湿地公园纪念章",
      kind: "景点",
      place: "示例地点 · 湿地公园游客中心",
      collected: 1,
      date: daysAgo(13),
      note: "示例条目：盖到后打勾，上传实拍图和目标图可以滑动比对。",
      isExample: 1,
    },
    {
      name: "示例 · 老车站纪念章",
      kind: "车站",
      place: "示例地点 · 老火车站",
      collected: 0,
      date: "",
      note: "还没去盖，先放进收集册。",
      isExample: 1,
    },
    {
      name: "示例 · 自然博物馆章",
      kind: "博物馆",
      place: "示例地点 · 自然博物馆",
      collected: 0,
      date: "",
      note: "",
      isExample: 1,
    },
  ]);
}

const okResponse = z.object({ ok: z.literal(true) });

export const Actions = {
  getState: defineAction({
    description: "读取册子资料、纪念照、生物图鉴与印章册的全部条目（首次打开时写入可清空的示例）。",
    request: z.object({}),
    response: z.object({
      profile: z.object({
        bookName: z.string(),
        ownerName: z.string(),
        onboarded: z.boolean(),
      }),
      memorials: z.array(memorialShape),
      dex: z.array(dexShape),
      stamps: z.array(stampShape),
      exampleCount: z.number(),
    }),
    async handler(ctx) {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      const [setting] = await db.select().from(schema.settings).where(eq(schema.settings.id, 1));
      const memRows = await db
        .select()
        .from(schema.memorials)
        .orderBy(desc(schema.memorials.date), desc(schema.memorials.id));
      const dexRows = await db
        .select()
        .from(schema.dexEntries)
        .orderBy(desc(schema.dexEntries.date), desc(schema.dexEntries.id));
      const stampRows = await db
        .select()
        .from(schema.stamps)
        .orderBy(asc(schema.stamps.collected), desc(schema.stamps.date), desc(schema.stamps.id));
      const memorials = await Promise.all(
        memRows.map(async (r) => ({
          id: r.id, title: r.title, date: r.date, place: r.place, mood: r.mood,
          companions: r.companions, note: r.note,
          photoUrl: await urlFor(ctx, r.photoKey),
          lat: r.lat, lng: r.lng, favorite: r.favorite === 1, isExample: r.isExample === 1,
        })),
      );
      const dex = await Promise.all(
        dexRows.map(async (r) => ({
          id: r.id, name: r.name, category: r.category, rarity: r.rarity, status: r.status,
          place: r.place, date: r.date, features: r.features, note: r.note,
          photoUrl: await urlFor(ctx, r.photoKey),
          lat: r.lat, lng: r.lng, isExample: r.isExample === 1,
        })),
      );
      const stamps = await Promise.all(
        stampRows.map(async (r) => ({
          id: r.id, name: r.name, kind: r.kind, place: r.place,
          collected: r.collected === 1, date: r.date, note: r.note,
          targetPhotoUrl: await urlFor(ctx, r.targetPhotoKey),
          actualPhotoUrl: await urlFor(ctx, r.actualPhotoKey),
          lat: r.lat, lng: r.lng, isExample: r.isExample === 1,
        })),
      );
      return {
        profile: {
          bookName: setting?.bookName ?? "",
          ownerName: setting?.ownerName ?? "",
          onboarded: (setting?.onboarded ?? 0) === 1,
        },
        memorials,
        dex,
        stamps,
        exampleCount:
          memorials.filter((m) => m.isExample).length +
          dex.filter((d) => d.isExample).length +
          stamps.filter((s) => s.isExample).length,
      };
    },
  }),

  saveProfile: defineAction({
    description: "保存册子名与收藏者昵称（首次自填，之后可改）。",
    request: z.object({
      bookName: z.string().trim().max(30),
      ownerName: z.string().trim().max(20),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      await ensureSeed(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.settings)
        .set({ bookName: args.bookName, ownerName: args.ownerName, onboarded: 1 })
        .where(eq(schema.settings.id, 1));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearExamples: defineAction({
    description: "清空全部示例条目（纪念照、图鉴、印章册中的示例）。",
    request: z.object({}),
    response: z.object({ removed: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const mem = await db.select().from(schema.memorials).where(eq(schema.memorials.isExample, 1));
      const dex = await db.select().from(schema.dexEntries).where(eq(schema.dexEntries.isExample, 1));
      const st = await db.select().from(schema.stamps).where(eq(schema.stamps.isExample, 1));
      for (const r of mem) if (r.photoKey) await ctx.blobs.delete(r.photoKey).catch(() => undefined);
      for (const r of dex) if (r.photoKey) await ctx.blobs.delete(r.photoKey).catch(() => undefined);
      for (const r of st) {
        if (r.targetPhotoKey) await ctx.blobs.delete(r.targetPhotoKey).catch(() => undefined);
        if (r.actualPhotoKey) await ctx.blobs.delete(r.actualPhotoKey).catch(() => undefined);
      }
      await db.delete(schema.memorials).where(eq(schema.memorials.isExample, 1));
      await db.delete(schema.dexEntries).where(eq(schema.dexEntries.isExample, 1));
      await db.delete(schema.stamps).where(eq(schema.stamps.isExample, 1));
      ctx.invalidateQueries();
      return { removed: mem.length + dex.length + st.length };
    },
  }),

  saveMemorial: defineAction({
    description: "新增或修改一张外出纪念照条目（地点、心情、照片、坐标）。",
    request: z.object({
      id: z.number().int().positive().optional(),
      title: z.string().trim().min(1, "请填写标题").max(60),
      date: dateStr,
      place: z.string().trim().max(60).default(""),
      mood: z.string().trim().min(1).max(12),
      companions: z.string().trim().max(40).default(""),
      note: z.string().trim().max(500).default(""),
      photo: photoInput,
      lat,
      lng,
      favorite: z.boolean().default(false),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      if (args.id) {
        const [row] = await db.select().from(schema.memorials).where(eq(schema.memorials.id, args.id));
        if (!row) throw new Error("这条纪念照不存在了");
        const photoKey = await storePhoto(ctx, args.photo, row.photoKey);
        await db
          .update(schema.memorials)
          .set({
            title: args.title, date: args.date, place: args.place, mood: args.mood,
            companions: args.companions, note: args.note, photoKey,
            lat: args.lat ?? null, lng: args.lng ?? null,
            favorite: args.favorite ? 1 : 0, isExample: 0,
          })
          .where(eq(schema.memorials.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const photoKey = await storePhoto(ctx, args.photo, null);
      const [inserted] = await db
        .insert(schema.memorials)
        .values({
          title: args.title, date: args.date, place: args.place, mood: args.mood,
          companions: args.companions, note: args.note, photoKey,
          lat: args.lat ?? null, lng: args.lng ?? null,
          favorite: args.favorite ? 1 : 0,
        })
        .returning();
      if (!inserted) throw new Error("保存失败，请重试");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteMemorial: defineAction({
    description: "删除一张纪念照条目及其照片。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.memorials).where(eq(schema.memorials.id, args.id));
      if (row?.photoKey) await ctx.blobs.delete(row.photoKey).catch(() => undefined);
      await db.delete(schema.memorials).where(eq(schema.memorials.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  toggleFavorite: defineAction({
    description: "切换纪念照的收藏标记。",
    request: z.object({ id: z.number().int().positive(), favorite: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.memorials)
        .set({ favorite: args.favorite ? 1 : 0 })
        .where(eq(schema.memorials.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveDex: defineAction({
    description: "新增或修改一条生物图鉴条目（动植物、类别、稀有度、照片、坐标、已收录/想找）。",
    request: z.object({
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1, "请填写名称").max(40),
      category: z.string().trim().min(1).max(12),
      rarity: z.string().trim().min(1).max(12),
      status: z.enum(["collected", "wishlist"]),
      place: z.string().trim().max(60).default(""),
      date: dateStr,
      features: z.string().trim().max(120).default(""),
      note: z.string().trim().max(500).default(""),
      photo: photoInput,
      lat,
      lng,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        name: args.name, category: args.category, rarity: args.rarity, status: args.status,
        place: args.place, date: args.date, features: args.features, note: args.note,
        lat: args.lat ?? null, lng: args.lng ?? null,
      };
      if (args.id) {
        const [row] = await db.select().from(schema.dexEntries).where(eq(schema.dexEntries.id, args.id));
        if (!row) throw new Error("这条图鉴不存在了");
        const photoKey = await storePhoto(ctx, args.photo, row.photoKey);
        await db
          .update(schema.dexEntries)
          .set({ ...values, photoKey, isExample: 0 })
          .where(eq(schema.dexEntries.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const photoKey = await storePhoto(ctx, args.photo, null);
      const [inserted] = await db
        .insert(schema.dexEntries)
        .values({ ...values, photoKey })
        .returning();
      if (!inserted) throw new Error("保存失败，请重试");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteDex: defineAction({
    description: "删除一条生物图鉴条目及其照片。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.dexEntries).where(eq(schema.dexEntries.id, args.id));
      if (row?.photoKey) await ctx.blobs.delete(row.photoKey).catch(() => undefined);
      await db.delete(schema.dexEntries).where(eq(schema.dexEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setDexStatus: defineAction({
    description: "把图鉴条目标记为已收录或想找。",
    request: z.object({
      id: z.number().int().positive(),
      status: z.enum(["collected", "wishlist"]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.dexEntries)
        .set({ status: args.status })
        .where(eq(schema.dexEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveStamp: defineAction({
    description: "新增或修改一枚印章条目（目标图与实拍图用于照片比对）。",
    request: z.object({
      id: z.number().int().positive().optional(),
      name: z.string().trim().min(1, "请填写印章名称").max(60),
      kind: z.string().trim().min(1).max(12),
      place: z.string().trim().max(60).default(""),
      collected: z.boolean().default(false),
      date: dateStr,
      note: z.string().trim().max(500).default(""),
      targetPhoto: photoInput,
      actualPhoto: photoInput,
      lat,
      lng,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const values = {
        name: args.name, kind: args.kind, place: args.place,
        collected: args.collected ? 1 : 0, date: args.date, note: args.note,
        lat: args.lat ?? null, lng: args.lng ?? null,
      };
      if (args.id) {
        const [row] = await db.select().from(schema.stamps).where(eq(schema.stamps.id, args.id));
        if (!row) throw new Error("这枚印章不存在了");
        const targetPhotoKey = await storePhoto(ctx, args.targetPhoto, row.targetPhotoKey);
        const actualPhotoKey = await storePhoto(ctx, args.actualPhoto, row.actualPhotoKey);
        await db
          .update(schema.stamps)
          .set({ ...values, targetPhotoKey, actualPhotoKey, isExample: 0 })
          .where(eq(schema.stamps.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id };
      }
      const targetPhotoKey = await storePhoto(ctx, args.targetPhoto, null);
      const actualPhotoKey = await storePhoto(ctx, args.actualPhoto, null);
      const [inserted] = await db
        .insert(schema.stamps)
        .values({ ...values, targetPhotoKey, actualPhotoKey })
        .returning();
      if (!inserted) throw new Error("保存失败，请重试");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteStamp: defineAction({
    description: "删除一枚印章条目及其照片。",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.stamps).where(eq(schema.stamps.id, args.id));
      if (row?.targetPhotoKey) await ctx.blobs.delete(row.targetPhotoKey).catch(() => undefined);
      if (row?.actualPhotoKey) await ctx.blobs.delete(row.actualPhotoKey).catch(() => undefined);
      await db.delete(schema.stamps).where(eq(schema.stamps.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setStampCollected: defineAction({
    description: "给印章打勾（已盖到）或取消打勾。",
    request: z.object({ id: z.number().int().positive(), collected: z.boolean() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.stamps)
        .set({ collected: args.collected ? 1 : 0 })
        .where(eq(schema.stamps.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
