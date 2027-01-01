package com.hoppic.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat

/**
 * Handles Accept / Decline action buttons from incoming HopPic call notifications
 * and forwards the action cleanly to MainActivity.
 */
class CallActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_ACCEPT = "com.hoppic.app.CALL_ACCEPT"
        const val ACTION_DECLINE = "com.hoppic.app.CALL_DECLINE"
        const val EXTRA_ROOM_ID = "extra_room_id"
        const val EXTRA_CALL_ACTION = "extra_call_action"
        const val CALL_NOTIF_ID = 4402
    }

    override fun onReceive(context: Context, intent: Intent) {
        val roomId = intent.getStringExtra(EXTRA_ROOM_ID).orEmpty()
        val action = when (intent.action) {
            ACTION_ACCEPT -> "accept"
            ACTION_DECLINE -> "decline"
            else -> return
        }

        NotificationManagerCompat.from(context).cancel(CALL_NOTIF_ID)

        if (action == "accept") {
            val openIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_ROOM_ID, roomId)
                putExtra(EXTRA_CALL_ACTION, action)
            }
            context.startActivity(openIntent)
        } else {
            val broadcast = Intent(MainActivity.ACTION_CALL_ACTION_INTERNAL).apply {
                setPackage(context.packageName)
                putExtra(EXTRA_ROOM_ID, roomId)
                putExtra(EXTRA_CALL_ACTION, action)
            }
            context.sendBroadcast(broadcast)
        }
    }
}
