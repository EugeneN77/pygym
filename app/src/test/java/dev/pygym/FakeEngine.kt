package dev.pygym

import org.json.JSONArray
import org.json.JSONObject

/** Predictable runner for UI tests: code containing "# SOLVED" prints the expected output. */
class FakeEngine : Engine {
    var runs = 0
    var lastPayload: JSONObject? = null

    override fun warm() {}

    override suspend fun run(payload: String): String {
        runs++
        val p = JSONObject(payload).also { lastPayload = it }
        val main = p.getJSONObject("files").getString("main.py")
        val expected = if (p.isNull("expected")) "ran" else p.getString("expected")
        val error = if ("raise" in main) JSONObject().put("type", "SyntaxError").put("message", "expected ':'")
            .put("file", "main.py").put("line", 2).put("column", 7).put("traceback", "SyntaxError: expected ':'") else JSONObject.NULL
        val output = if (error != JSONObject.NULL) "" else if ("# SOLVED" in main || p.isNull("expected")) "$expected\n" else "wrong\n"
        val steps = JSONArray().put(JSONObject().put("file", "main.py").put("line", 1).put("scope", "<module>")
            .put("after", false).put("variables", JSONObject().put("n", "3")))
        return JSONObject().put("status", "ok").put("report", JSONObject()
            .put("output", output).put("error", error).put("variables", JSONObject().put("n", "3"))
            .put("steps", if (p.getBoolean("debug")) steps else JSONArray()).put("truncated", false)
            .put("failedCheck", JSONObject.NULL).put("checksPassed", p.getJSONArray("checks").length())
            .put("checksTotal", p.getJSONArray("checks").length())).toString()
    }

    override fun stop() {}
    override fun close() {}
}
