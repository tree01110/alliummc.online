import java.awt.image.BufferedImage;
import java.io.File;
import java.lang.reflect.Method;
import java.util.List;
import java.util.Optional;
import javax.imageio.ImageIO;

public class SurveyTerrain {
  private static Class<?> type(String name) throws ReflectiveOperationException {
    return Class.forName(name);
  }

  public static void main(String[] args) throws Exception {
    if (args.length != 7) throw new IllegalArgumentException("seed minX minZ maxX maxZ pixels output");
    long seed = Long.parseLong(args[0]);
    int minX = Integer.parseInt(args[1]), minZ = Integer.parseInt(args[2]);
    int maxX = Integer.parseInt(args[3]), maxZ = Integer.parseInt(args[4]);
    int size = Integer.parseInt(args[5]);
    if (maxX <= minX || maxZ <= minZ || size < 32 || size > 1024)
      throw new IllegalArgumentException("Invalid bounds or image size");
    type("org.bukkit.craftbukkit.Main").getMethod("main", String[].class)
      .invoke(null, (Object)new String[] {"nogui"});
    Class<?> bukkit = type("org.bukkit.Bukkit");
    Method getWorlds = bukkit.getMethod("getWorlds");
    List<?> worlds = List.of();
    for (int attempt = 0; attempt < 90; attempt++) {
      Thread.sleep(1000);
      try { worlds = (List<?>)getWorlds.invoke(null); }
      catch (ReflectiveOperationException ex) { continue; }
      if (!worlds.isEmpty()) break;
    }
    if (worlds.isEmpty()) throw new IllegalStateException("Local world did not load");
    try {
      Object world = worlds.get(0);
      long actualSeed = (long)type("org.bukkit.World").getMethod("getSeed").invoke(world);
      if (actualSeed != seed) throw new IllegalStateException("Unexpected overworld seed: " + actualSeed);
      render(world, minX, minZ, maxX, maxZ, size, new File(args[6]));
      System.out.println("Rendered " + size + "x" + size + " overview for verified seed " + actualSeed);
    } finally {
      bukkit.getMethod("shutdown").invoke(null);
    }
  }

  private static void render(Object world, int minX, int minZ, int maxX, int maxZ, int size, File file) throws Exception {
    Object level = type("org.bukkit.craftbukkit.CraftWorld").getMethod("getHandle").invoke(world);
    Object chunks = type("net.minecraft.server.level.ServerLevel").getMethod("getChunkSource").invoke(level);
    Class<?> cache = type("net.minecraft.server.level.ServerChunkCache");
    Object generator = cache.getMethod("getGenerator").invoke(chunks);
    Object state = cache.getMethod("randomState").invoke(chunks);
    Class<?> generatorType = type("net.minecraft.world.level.chunk.ChunkGenerator");
    Class<?> heightType = type("net.minecraft.world.level.levelgen.Heightmap$Types");
    Class<?> stateType = type("net.minecraft.world.level.levelgen.RandomState");
    Object floor = heightType.getField("OCEAN_FLOOR_WG").get(null);
    Method getHeight = generatorType.getMethod("getFirstFreeHeight", int.class, int.class, heightType,
        type("net.minecraft.world.level.LevelHeightAccessor"), stateType);
    int sea = (int)generatorType.getMethod("getSeaLevel").invoke(generator);
    Object source = generatorType.getMethod("getBiomeSource").invoke(generator);
    Object resolver = type("net.minecraft.world.level.biome.BiomeSource")
        .getMethod("createUncachedResolver", stateType).invoke(source, state);
    Method biomeAt = type("net.minecraft.world.level.biome.NoiseBiomeResolver")
        .getMethod("getNoiseBiome", int.class, int.class, int.class);
    Method keyOf = type("net.minecraft.core.Holder").getMethod("unwrapKey");
    Method identifier = type("net.minecraft.resources.ResourceKey").getMethod("identifier");
    BufferedImage picture = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
    int[] heights = new int[size];
    for (int row = 0; row < size; row++) {
      int z = minZ + (int)((row + .5) * (maxZ - minZ) / size);
      for (int col = 0; col < size; col++) {
        int x = minX + (int)((col + .5) * (maxX - minX) / size);
        int y = (int)getHeight.invoke(generator, x, z, floor, level, state) - 1;
        Object biome = biomeAt.invoke(resolver, Math.floorDiv(x, 4), Math.floorDiv(Math.max(y, sea), 4), Math.floorDiv(z, 4));
        Optional<?> key = (Optional<?>)keyOf.invoke(biome);
        String name = key.isPresent() ? identifier.invoke(key.get()).toString() : "";
        int shade = row == 0 || y < sea ? 0 : Math.min(24, Math.max(-24, (y - heights[col]) * 2));
        picture.setRGB(col, row, tint(palette(name, y, sea), shade));
        heights[col] = y;
      }
    }
    if (!ImageIO.write(picture, "png", file)) throw new IllegalStateException("PNG writer unavailable");
  }

  private static int palette(String biome, int height, int sea) {
    if (height < sea - 1) {
      if (biome.contains("frozen_ocean")) return 0x537ba6;
      if (biome.contains("warm_ocean")) return 0x3a8498;
      return height < sea - 18 ? 0x285478 : 0x306899;
    }
    if (biome.contains("beach") || biome.contains("desert")) return 0xcfb980;
    if (biome.contains("badlands")) return 0xaf734e;
    if (biome.contains("snow") || biome.contains("frozen") || biome.contains("ice")) return 0xdbe7e7;
    if (biome.contains("stony") || biome.contains("jagged")) return 0x858886;
    if (biome.contains("cherry")) return 0xd88ead;
    if (biome.contains("swamp")) return 0x6a8043;
    if (biome.contains("savanna")) return 0x979e58;
    if (biome.contains("taiga")) return 0x57836c;
    if (biome.contains("forest") || biome.contains("jungle")) return 0x4f7f40;
    if (biome.contains("river")) return 0x507d95;
    return 0x78a153;
  }

  private static int tint(int color, int shade) {
    int r = Math.clamp((color >>> 16) + shade, 0, 255);
    int g = Math.clamp(((color >>> 8) & 255) + shade, 0, 255);
    int b = Math.clamp((color & 255) + shade, 0, 255);
    return (r << 16) | (g << 8) | b;
  }
}