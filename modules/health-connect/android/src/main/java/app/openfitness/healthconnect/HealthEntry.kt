package app.openfitness.healthconnect

import android.health.connect.datatypes.BodyFatRecord
import android.health.connect.datatypes.ExerciseSessionRecord
import android.health.connect.datatypes.ExerciseSessionType
import android.health.connect.datatypes.HydrationRecord
import android.health.connect.datatypes.MealType
import android.health.connect.datatypes.Metadata
import android.health.connect.datatypes.NutritionRecord
import android.health.connect.datatypes.Record as HealthRecord
import android.health.connect.datatypes.WeightRecord
import android.health.connect.datatypes.units.Energy
import android.health.connect.datatypes.units.Mass
import android.health.connect.datatypes.units.Percentage
import android.health.connect.datatypes.units.Volume
import android.os.Build
import androidx.annotation.RequiresApi
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.time.Instant

/** One thing to share, the way src/db/health.ts makes it. */
class HealthEntry : Record {
  @Field val kind: String = ""
  @Field val id: String = ""
  @Field val version: Double = 0.0
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val title: String? = null
  @Field val notes: String? = null
  @Field val meal: String? = null
  @Field val value: Double = 0.0
  @Field val nutrients: Map<String, Double> = emptyMap()
}

@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
fun recordClass(kind: String): Class<out HealthRecord> = when (kind) {
  "workout" -> ExerciseSessionRecord::class.java
  "food" -> NutritionRecord::class.java
  "water" -> HydrationRecord::class.java
  "fat" -> BodyFatRecord::class.java
  else -> WeightRecord::class.java
}

@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
fun HealthEntry.toRecord(): HealthRecord {
  // With an id of our own, a later version takes the place of the one that's there.
  val about = Metadata.Builder()
    .setClientRecordId(id)
    .setClientRecordVersion(version.toLong())
    .setRecordingMethod(Metadata.RECORDING_METHOD_MANUAL_ENTRY)
    .build()
  val from = Instant.ofEpochMilli(start.toLong())
  val to = Instant.ofEpochMilli(end.toLong())
  return when (kind) {
    "workout" ->
      ExerciseSessionRecord.Builder(about, from, to, ExerciseSessionType.EXERCISE_SESSION_TYPE_STRENGTH_TRAINING)
        .setTitle(title)
        .setNotes(notes)
        .build()
    "food" -> nutrition(NutritionRecord.Builder(about, from, to))
    "water" -> HydrationRecord.Builder(about, from, to, Volume.fromLiters(value)).build()
    "fat" -> BodyFatRecord.Builder(about, from, Percentage.fromValue(value)).build()
    else -> WeightRecord.Builder(about, from, Mass.fromGrams(value * 1000)).build()
  }
}

@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
private fun HealthEntry.nutrition(food: NutritionRecord.Builder): NutritionRecord {
  food.setMealName(title.orEmpty())
  food.setMealType(
    when (meal) {
      "breakfast" -> MealType.MEAL_TYPE_BREAKFAST
      "lunch" -> MealType.MEAL_TYPE_LUNCH
      "dinner" -> MealType.MEAL_TYPE_DINNER
      "snacks" -> MealType.MEAL_TYPE_SNACK
      else -> MealType.MEAL_TYPE_UNKNOWN
    }
  )
  for ((name, amount) in nutrients) {
    if (name == "energy") {
      food.setEnergy(Energy.fromCalories(amount * 1000)) // small calories
      continue
    }
    val mass = Mass.fromGrams(amount)
    when (name) {
      "protein" -> food.setProtein(mass)
      "totalCarbohydrate" -> food.setTotalCarbohydrate(mass)
      "dietaryFiber" -> food.setDietaryFiber(mass)
      "sugar" -> food.setSugar(mass)
      "totalFat" -> food.setTotalFat(mass)
      "saturatedFat" -> food.setSaturatedFat(mass)
      "transFat" -> food.setTransFat(mass)
      "monounsaturatedFat" -> food.setMonounsaturatedFat(mass)
      "polyunsaturatedFat" -> food.setPolyunsaturatedFat(mass)
      "cholesterol" -> food.setCholesterol(mass)
      "caffeine" -> food.setCaffeine(mass)
      "vitaminA" -> food.setVitaminA(mass)
      "thiamin" -> food.setThiamin(mass)
      "riboflavin" -> food.setRiboflavin(mass)
      "niacin" -> food.setNiacin(mass)
      "pantothenicAcid" -> food.setPantothenicAcid(mass)
      "vitaminB6" -> food.setVitaminB6(mass)
      "vitaminB12" -> food.setVitaminB12(mass)
      "vitaminC" -> food.setVitaminC(mass)
      "vitaminD" -> food.setVitaminD(mass)
      "vitaminE" -> food.setVitaminE(mass)
      "vitaminK" -> food.setVitaminK(mass)
      "folate" -> food.setFolate(mass)
      "calcium" -> food.setCalcium(mass)
      "copper" -> food.setCopper(mass)
      "iron" -> food.setIron(mass)
      "magnesium" -> food.setMagnesium(mass)
      "manganese" -> food.setManganese(mass)
      "phosphorus" -> food.setPhosphorus(mass)
      "potassium" -> food.setPotassium(mass)
      "selenium" -> food.setSelenium(mass)
      "sodium" -> food.setSodium(mass)
      "zinc" -> food.setZinc(mass)
    }
  }
  return food.build()
}
