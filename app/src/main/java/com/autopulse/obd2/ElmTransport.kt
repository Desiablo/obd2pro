package com.autopulse.obd2

interface ElmTransport {
    val name: String
    val isConnected: Boolean
    fun connect()
    fun sendCommand(cmd: String, timeoutMs: Long = 2000L): String
    fun clearBuffer() {}
    fun disconnect()
}
