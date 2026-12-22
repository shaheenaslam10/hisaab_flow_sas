package com.hisaabflow.app;

final class ReleaseVersion {
    private static int[] parts(String value) {
        if (!value.matches("[0-9]{1,9}\\.[0-9]{1,9}\\.[0-9]{1,9}")) throw new IllegalArgumentException();
        String[] p = value.split("\\.");
        return new int[] { Integer.parseInt(p[0]), Integer.parseInt(p[1]), Integer.parseInt(p[2]) };
    }

    static boolean newer(String release, String installed) {
        int[] a = parts(release), b = parts(installed);
        for (int i = 0; i < 3; i++) if (a[i] != b[i]) return a[i] > b[i];
        return false;
    }
}
