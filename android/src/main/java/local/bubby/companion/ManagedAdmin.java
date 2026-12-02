package local.bubby.companion;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.RestrictionsManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.widget.Toast;

public final class ManagedAdmin extends DeviceAdminReceiver {
    private static final String GAME = "org.supertuxkart.stk";

    private static boolean owner(Activity activity) {
        return activity.getSystemService(DevicePolicyManager.class).isDeviceOwnerApp(activity.getPackageName());
    }

    private static boolean approved(Activity activity) {
        return activity.getSystemService(RestrictionsManager.class).getApplicationRestrictions()
                .getBoolean("approved_dedicated_device", false);
    }

    static void choose(Activity activity) {
        try {
            if (!owner(activity)) {
                message(activity, "Game controls require BUBBY to be the existing device owner.");
                return;
            }
            if (!approved(activity)) {
                message(activity, "Dedicated-device approval is required.");
                return;
            }
            boolean paused = activity.getSystemService(DevicePolicyManager.class)
                    .isPackageSuspended(new ComponentName(activity, ManagedAdmin.class), GAME);
            String verb = paused ? "Resume" : "Pause";
            new AlertDialog.Builder(activity).setTitle(verb + " SuperTuxKart?")
                    .setMessage(GAME + (paused ? " will be available again." : " will stay paused until you resume it here."))
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton(verb + " game", (d, w) -> apply(activity, !paused)).show();
        } catch (PackageManager.NameNotFoundException | SecurityException e) {
            message(activity, "SuperTuxKart is unavailable on this device.");
        }
    }

    private static void apply(Activity activity, boolean suspend) {
        try {
            if (!owner(activity) || !approved(activity)) {
                message(activity, "Device approval is unavailable.");
                return;
            }
            ApplicationInfo game = activity.getPackageManager().getApplicationInfo(GAME, 0);
            if ((game.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0) {
                message(activity, "System applications are excluded.");
                return;
            }
            DevicePolicyManager policy = activity.getSystemService(DevicePolicyManager.class);
            ComponentName admin = new ComponentName(activity, ManagedAdmin.class);
            String[] failed = policy.setPackagesSuspended(admin, new String[]{GAME}, suspend);
            boolean applied = failed.length == 0 && policy.isPackageSuspended(admin, GAME) == suspend;
            message(activity, applied ? (suspend ? "SuperTuxKart paused." : "SuperTuxKart resumed.")
                    : "Android could not apply the change.");
        } catch (PackageManager.NameNotFoundException | SecurityException | IllegalArgumentException e) {
            message(activity, "Android could not change SuperTuxKart on this device.");
        }
    }

    private static void message(Activity activity, String text) {
        Toast.makeText(activity, text, Toast.LENGTH_LONG).show();
    }
}
