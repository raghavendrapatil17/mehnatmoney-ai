package app.mehnatmoney.textreader

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Reads printed or handwritten text from a photo on the phone with ML Kit (Latin and Devanagari scripts).
// Returns the lines in reading order. Nothing is uploaded and nothing is stored.
class TextReaderModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TextReader")

    AsyncFunction("readLines") { uri: String, script: String, promise: Promise ->
      val context = appContext.reactContext ?: return@AsyncFunction promise.reject(CodedException("No context"))
      val image = try {
        InputImage.fromFilePath(context, Uri.parse(uri))
      } catch (error: Exception) {
        return@AsyncFunction promise.reject(CodedException("Could not open the photo", error))
      }
      val recognizer = if (script == "devanagari") {
        TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
      } else {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
      }
      recognizer.process(image)
        .addOnSuccessListener { result ->
          val lines = result.textBlocks.flatMap { block -> block.lines }
            .sortedWith(compareBy({ it.boundingBox?.top ?: 0 }, { it.boundingBox?.left ?: 0 }))
            .map { it.text }
          recognizer.close()
          promise.resolve(lines)
        }
        .addOnFailureListener { error ->
          recognizer.close()
          promise.reject(CodedException("Could not read the photo", error))
        }
    }
  }
}
