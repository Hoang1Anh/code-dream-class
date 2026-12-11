// CdcAgent — phần “tay chân” khoá máy trên Windows cho app Code Dream Class (Electron).
//   CdcAgent.exe run      : chặn phím hệ thống, ẩn taskbar, mỗi giây in JSON (tiến trình, cửa sổ trước, USB) ra stdout.
//                           Đọc lệnh từ stdin: "eject E:" | "quit". stdin đóng (app CDC chết) cũng tự dọn và thoát.
//   CdcAgent.exe restore  : hiện lại taskbar (dọn sau khi app bị tắt bất thường).
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

internal static class Program
{
    private const int WH_KEYBOARD_LL = 13;
    private const int WM_KEYDOWN = 0x0100, WM_KEYUP = 0x0101, WM_SYSKEYDOWN = 0x0104, WM_SYSKEYUP = 0x0105;
    private const int VK_TAB = 0x09, VK_ESCAPE = 0x1B, VK_LWIN = 0x5B, VK_RWIN = 0x5C, VK_F4 = 0x73;
    private const int VK_CONTROL = 0x11, VK_SHIFT = 0x10;
    private const int LLKHF_ALTDOWN = 0x20;

    private delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);
    private static HookProc _proc; // giữ tham chiếu để GC không thu hồi
    private static IntPtr _hook = IntPtr.Zero;
    private static readonly object KhoaGhi = new object();

    [StructLayout(LayoutKind.Sequential)]
    private struct KBDLLHOOKSTRUCT { public int vkCode; public int scanCode; public int flags; public int time; public IntPtr extra; }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam; public IntPtr lParam; public uint time; public int x; public int y; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct PROCESSENTRY32W
    {
        public uint dwSize; public uint cntUsage; public uint th32ProcessID; public IntPtr th32DefaultHeapID;
        public uint th32ModuleID; public uint cntThreads; public uint th32ParentProcessID; public int pcPriClassBase;
        public uint dwFlags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string szExeFile;
    }

    [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetWindowsHookEx(int id, HookProc fn, IntPtr mod, uint thread);
    [DllImport("user32.dll")] private static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] private static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string cls, string name);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string name);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int cmd);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string name);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32FirstW(IntPtr snap, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32NextW(IntPtr snap, ref PROCESSENTRY32W e);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);

    private static int Main(string[] args)
    {
        var lenh = args.Length > 0 ? args[0] : "run";
        if (lenh == "restore") { HienTaskbar(true); return 0; }
        Console.OutputEncoding = new UTF8Encoding(false);

        var hook = new Thread(ChayHook) { IsBackground = true };
        hook.Start();
        HienTaskbar(false);
        new Thread(DocLenh) { IsBackground = true }.Start();

        while (true)
        {
            try
            {
                Ghi("{\"t\":\"ps\",\"ds\":[" + TienTrinh() + "]}");
                GetWindowThreadProcessId(GetForegroundWindow(), out var fg);
                Ghi("{\"t\":\"fg\",\"pid\":" + fg + "}");
                Ghi("{\"t\":\"usb\",\"ds\":[" + Usb() + "]}");
                HienTaskbar(false); // Explorer khởi động lại sẽ hiện taskbar — ẩn lại
            }
            catch (Exception e) { Ghi("{\"t\":\"loi\",\"m\":" + Json(e.Message) + "}"); }
            Thread.Sleep(1000);
        }
    }

    private static void DocLenh()
    {
        string dong;
        while ((dong = Console.In.ReadLine()) != null)
        {
            if (dong == "quit") break;
            if (dong.StartsWith("eject ")) ThaoUsb(dong.Substring(6).Trim());
        }
        DonDep();
        Environment.Exit(0);
    }

    private static void DonDep()
    {
        if (_hook != IntPtr.Zero) UnhookWindowsHookEx(_hook);
        HienTaskbar(true);
    }

    private static void ChayHook()
    {
        _proc = XuLyPhim;
        _hook = SetWindowsHookEx(WH_KEYBOARD_LL, _proc, GetModuleHandle(null), 0);
        while (GetMessage(out var msg, IntPtr.Zero, 0, 0) > 0) { }
    }

    private static bool Nhan(int vk) => (GetAsyncKeyState(vk) & 0x8000) != 0;

    private static IntPtr XuLyPhim(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            var msg = wParam.ToInt32();
            if (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN || msg == WM_KEYUP || msg == WM_SYSKEYUP)
            {
                var k = Marshal.PtrToStructure<KBDLLHOOKSTRUCT>(lParam);
                var alt = (k.flags & LLKHF_ALTDOWN) != 0;
                var ctrl = Nhan(VK_CONTROL);
                var chan = k.vkCode == VK_LWIN || k.vkCode == VK_RWIN            // Start, Win+D, Win+Tab...
                           || (alt && (k.vkCode == VK_TAB || k.vkCode == VK_ESCAPE || k.vkCode == VK_F4))
                           || (ctrl && k.vkCode == VK_ESCAPE);                      // Ctrl+Esc, Ctrl+Shift+Esc
                if (chan) return (IntPtr)1;
            }
        }
        return CallNextHookEx(_hook, nCode, wParam, lParam);
    }

    private static void HienTaskbar(bool hien)
    {
        var cmd = hien ? 5 : 0;
        var tray = FindWindow("Shell_TrayWnd", null);
        if (tray != IntPtr.Zero) ShowWindow(tray, cmd);
        var phu = IntPtr.Zero;
        while ((phu = FindWindowEx(IntPtr.Zero, phu, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) ShowWindow(phu, cmd);
    }

    private static string TienTrinh()
    {
        var sb = new StringBuilder();
        var snap = CreateToolhelp32Snapshot(2, 0);
        if (snap == IntPtr.Zero || snap == new IntPtr(-1)) return "";
        try
        {
            var e = new PROCESSENTRY32W { dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W)) };
            if (!Process32FirstW(snap, ref e)) return "";
            do
            {
                if (sb.Length > 0) sb.Append(',');
                sb.Append('[').Append(e.th32ProcessID).Append(',').Append(e.th32ParentProcessID).Append(',')
                  .Append(Json(e.szExeFile)).Append(',').Append(Json(DuongDan(e.th32ProcessID))).Append(']');
            } while (Process32NextW(snap, ref e));
        }
        finally { CloseHandle(snap); }
        return sb.ToString();
    }

    private static string DuongDan(uint pid)
    {
        var h = OpenProcess(0x1000, false, pid); // PROCESS_QUERY_LIMITED_INFORMATION
        if (h == IntPtr.Zero) return "";
        try
        {
            var sb = new StringBuilder(1024);
            var size = sb.Capacity;
            return QueryFullProcessImageName(h, 0, sb, ref size) ? sb.ToString() : "";
        }
        finally { CloseHandle(h); }
    }

    private static string Usb()
    {
        var ds = new List<string>();
        foreach (var d in DriveInfo.GetDrives())
        {
            try { if (d.DriveType == DriveType.Removable && d.IsReady) ds.Add(Json(d.Name.TrimEnd('\\'))); }
            catch { /* ổ đang rút ra */ }
        }
        return string.Join(",", ds);
    }

    private static void ThaoUsb(string o)
    {
        try
        {
            var shellType = Type.GetTypeFromProgID("Shell.Application");
            var shell = Activator.CreateInstance(shellType);
            var myComputer = shellType.InvokeMember("NameSpace", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { 17 });
            var item = myComputer.GetType().InvokeMember("ParseName", System.Reflection.BindingFlags.InvokeMethod, null, myComputer, new object[] { o });
            item?.GetType().InvokeMember("InvokeVerb", System.Reflection.BindingFlags.InvokeMethod, null, item, new object[] { "Eject" });
        }
        catch (Exception e) { Ghi("{\"t\":\"loi\",\"m\":" + Json("eject: " + e.Message) + "}"); }
    }

    private static void Ghi(string dong)
    {
        lock (KhoaGhi) { Console.Out.WriteLine(dong); Console.Out.Flush(); }
    }

    private static string Json(string s)
    {
        var sb = new StringBuilder("\"");
        foreach (var c in s ?? "")
        {
            if (c == '"' || c == '\\') sb.Append('\\').Append(c);
            else if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
            else sb.Append(c);
        }
        return sb.Append('"').ToString();
    }
}
