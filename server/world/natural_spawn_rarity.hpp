#pragma once

#include "world/garden_map.hpp"

namespace florr::world {

inline constexpr double super_to_eternal_chance = 0.05;
inline constexpr double super_to_unique_chance = 0.03;

[[nodiscard]] inline bool natural_spawn_area_allows_eternal(const MapSpawnArea& area) {
  // A forced rarity is exact. A cap at Super or below also forbids promotion.
  return !area.force_rarity && (!area.max_rarity || *area.max_rarity >= Rarity::eternal);
}

[[nodiscard]] inline bool natural_spawn_area_allows_unique(const MapSpawnArea& area) {
  // A forced rarity is exact. A cap below Unique forbids promotion.
  return !area.force_rarity && (!area.max_rarity || *area.max_rarity >= Rarity::unique);
}

struct NaturalSpawnRarity {
  Rarity rarity{Rarity::common};
  // An Eternal or Unique promoted from a natural Super still occupies the Super slot.
  bool consumes_super_slot{};
};

[[nodiscard]] inline NaturalSpawnRarity resolve_natural_spawn_rarity(
    Rarity selected, bool has_eternal_data, bool area_allows_eternal, double sample,
    bool has_unique_data = false, bool area_allows_unique = false) {
  const bool consumes_super_slot = selected == Rarity::super;
  if (consumes_super_slot) {
    if (has_unique_data && area_allows_unique && sample < super_to_unique_chance) {
      return {Rarity::unique, true};
    }
    const double eternal_start =
        (has_unique_data && area_allows_unique) ? super_to_unique_chance : 0.0;
    if (has_eternal_data && area_allows_eternal && sample >= eternal_start &&
        sample < eternal_start + super_to_eternal_chance) {
      return {Rarity::eternal, true};
    }
  }
  return {selected, consumes_super_slot};
}

}  // namespace florr::world
