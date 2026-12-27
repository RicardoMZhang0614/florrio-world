#pragma once

#include "core/level_stats.hpp"
#include "core/npc_rules.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace florr::core {

inline constexpr std::uint32_t high_level_experience_threshold = 200;
inline constexpr std::uint32_t maximum_experience_multiplier = 10'000;
inline constexpr double high_level_crystal_recharge_half_life = 2 * 60 * 60;
inline constexpr std::int64_t native_crystal_capacity_divisor = 20;
inline constexpr std::int64_t high_level_crystal_capacity_divisor = 4;

inline std::int64_t level_experience_span(std::uint32_t level) {
  if (level < 1 || level >= level_experience_thresholds.size()) return 0;
  return level_experience_thresholds[level] - level_experience_thresholds[level - 1];
}

inline std::int64_t saturating_multiply_experience(std::int64_t value, std::uint32_t multiplier,
                                                   std::int64_t limit) {
  if (value <= 0 || multiplier == 0 || limit <= 0) return 0;
  const auto factor = static_cast<std::int64_t>(multiplier);
  if (value > limit / factor) return limit;
  return value * factor;
}

inline std::int64_t mob_defeat_experience(std::int64_t current_experience, std::uint8_t rarity,
                                          std::uint64_t base_experience,
                                          std::uint32_t experience_multiplier,
                                          std::int64_t max_experience) {
  const auto clamped_current = std::clamp<std::int64_t>(current_experience, 0, max_experience);
  const auto headroom = max_experience - clamped_current;
  if (headroom <= 0) return 0;
  std::int64_t base = static_cast<std::int64_t>(
      std::min<std::uint64_t>(base_experience, static_cast<std::uint64_t>(max_experience)));
  const auto level = level_from_experience(clamped_current);
  if (level >= high_level_experience_threshold) {
    const auto span = level_experience_span(level);
    std::int64_t scaled{};
    if (rarity == 6) {
      scaled = span / 2000;  // Ultra: 0.05% of current level span (~2000 Ultras / level at 1x)
    } else if (rarity == 7) {
      scaled = span / 50;  // Super: 2.0% of current level span (~50 Supers / level at 1x)
    } else if (rarity >= 8) {
      scaled = (span / 100) * 15;  // Eternal/Unique: 15% of current level span (~7 / level at 1x)
    }
    base = std::max(base, scaled);
  }
  return saturating_multiply_experience(base, std::max<std::uint32_t>(1, experience_multiplier),
                                        headroom);
}

inline bool uses_boosted_crystal(std::int64_t experience) {
  return level_from_experience(experience) >= high_level_experience_threshold;
}

inline double crystal_half_life_for(std::int64_t experience) {
  return uses_boosted_crystal(experience) ? high_level_crystal_recharge_half_life
                                          : crystal_recharge_half_life;
}

inline std::int64_t crystal_capacity_for(std::int64_t experience, std::int64_t decayed_debt) {
  const auto divisor = uses_boosted_crystal(experience) ? high_level_crystal_capacity_divisor
                                                        : native_crystal_capacity_divisor;
  return std::max<std::int64_t>(1, (experience - decayed_debt) / divisor);
}

// Returns the 1x XP granted per absorbed petal before global experience_multiplier.
inline std::int64_t crystal_unit_experience(std::int64_t current_experience, int rarity) {
  if (rarity < 0 || rarity >= static_cast<int>(absorb_experience.size())) return 0;
  std::int64_t unit = absorb_experience[static_cast<std::size_t>(rarity)];
  const auto level = level_from_experience(current_experience);
  if (level >= high_level_experience_threshold) {
    const auto span = level_experience_span(level);
    std::int64_t scaled{};
    if (rarity == 4) {
      scaled = span / 20000;  // Legendary: 0.005% of current level span
    } else if (rarity == 5) {
      scaled = (span / 10000) * 3;  // Mythic: 0.03% of current level span
    } else if (rarity == 6) {
      scaled = (span / 1000) * 3;  // Ultra: 0.3% of current level span (~333 Ultras / level)
    } else if (rarity == 7) {
      scaled = (span / 100) * 6;  // Super: 6.0% of current level span (~17 Supers / level)
    }
    unit = std::max(unit, scaled);
  }
  return unit;
}

// Native client.wasm (f853/f2349) hardcodes crystal capacity = 0.05 * (exp - debt).
// Map server remaining energy E in [0, 1] to the equivalent spent debt so the native
// green Crystal energy bar and percentage readout match server energy exactly.
inline std::int64_t project_client_crystal_debt(std::int64_t experience, double energy) {
  const double spent_ratio = std::clamp(1.0 - energy, 0.0, 1.0);
  if (spent_ratio <= 0.0 || experience <= 0) return 0;
  const double k = 0.05 * spent_ratio;
  const double equivalent = (k / (1.0 + k)) * static_cast<double>(experience);
  return std::clamp<std::int64_t>(static_cast<std::int64_t>(std::llround(equivalent)), 0,
                                  experience);
}

}  // namespace florr::core
