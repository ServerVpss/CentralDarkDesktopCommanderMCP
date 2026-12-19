// Native receipt backend candidate, manual client only.
using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using Microsoft.Win32.SafeHandles;

public static class CDReceiptWin32 {
 [StructLayout(LayoutKind.Sequential)] struct Info {
  public uint attrs,ctL,ctH,atL,atH,wtL,wtH,volume,sizeH,sizeL,links,idH,idL;
 }
 [StructLayout(LayoutKind.Sequential)] struct SA {
  public int length; public IntPtr descriptor; public int inherit;
 }
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern SafeFileHandle CreateFileW(string p,uint access,uint share,IntPtr sec,uint mode,uint flags,IntPtr template);
 [DllImport("kernel32.dll",SetLastError=true)]
 static extern bool GetFileInformationByHandle(SafeFileHandle h,out Info info);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern uint GetFinalPathNameByHandleW(SafeFileHandle h,StringBuilder p,uint length,uint flags);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern bool MoveFileExW(string from,string to,uint flags);
 const uint OpenReparse=0x00200000, BackupSemantics=0x02000000;
 const int Limit=16384;
 static readonly SecurityIdentifier SystemSid=new SecurityIdentifier(WellKnownSidType.LocalSystemSid,null);
 static SecurityIdentifier User(){return WindowsIdentity.GetCurrent().User;}
 static string Normalize(string p){return p.TrimEnd('\\');}
 static FileSecurity PrivateFileAcl(){
  var acl=new FileSecurity();var user=User();
  acl.SetOwner(user);acl.SetAccessRuleProtection(true,false);
  foreach(var sid in new SecurityIdentifier[]{user,SystemSid})
   acl.AddAccessRule(new FileSystemAccessRule(sid,FileSystemRights.FullControl,AccessControlType.Allow));
  return acl;
 }
 static SafeFileHandle NativeOpen(string p,uint access,uint share,uint mode,uint flags,bool privateCreate){
  if(!privateCreate)return CreateFileW(p,access,share,IntPtr.Zero,mode,flags,IntPtr.Zero);
  // Elevated Windows token can otherwise assign ownership to Administrators.
  byte[] descriptor=PrivateFileAcl().GetSecurityDescriptorBinaryForm();
  GCHandle pinned=GCHandle.Alloc(descriptor,GCHandleType.Pinned);
  IntPtr sa=IntPtr.Zero;
  try{
   var a=new SA{length=Marshal.SizeOf(typeof(SA)),descriptor=pinned.AddrOfPinnedObject(),inherit=0};
   sa=Marshal.AllocHGlobal(a.length);Marshal.StructureToPtr(a,sa,false);
   var h=CreateFileW(p,access,share,sa,mode,flags,IntPtr.Zero);
   if(h.IsInvalid){int e=Marshal.GetLastWin32Error();h.Dispose();throw new Win32Exception(e);}
   return h;
  }finally{if(sa!=IntPtr.Zero)Marshal.FreeHGlobal(sa);pinned.Free();}
 }
 static SafeFileHandle Open(string p,bool directory,uint access,uint share,uint mode){
  var h=NativeOpen(p,access,share,mode,OpenReparse|(directory?BackupSemantics:0u),!directory&&(mode==1||mode==4));
  if(h.IsInvalid){int e=Marshal.GetLastWin32Error();h.Dispose();throw new Win32Exception(e);}
  try{
   Info info;
   if(!GetFileInformationByHandle(h,out info))throw new Win32Exception(Marshal.GetLastWin32Error());
   if((info.attrs&0x400)!=0)throw new IOException("REPARSE_REFUSED");
   if(((info.attrs&0x10)!=0)!=directory)throw new IOException("WRONG_KIND");
   if(!directory&&info.links!=1)throw new IOException("HARDLINK_REFUSED");
   var b=new StringBuilder(32768);
   uint n=GetFinalPathNameByHandleW(h,b,(uint)b.Capacity,0);
   if(n==0||n>=b.Capacity)throw new IOException("FINAL_PATH_UNAVAILABLE");
   string actual=b.ToString();
   if(actual.StartsWith(@"\\?\",StringComparison.Ordinal))actual=actual.Substring(4);
   if(!String.Equals(Normalize(actual),Normalize(p),StringComparison.OrdinalIgnoreCase))throw new IOException("FINAL_PATH_MISMATCH");
   return h;
  }catch{h.Dispose();throw;}
 }
 static DirectorySecurity PrivateAcl(){
  var acl=new DirectorySecurity();var user=User();
  acl.SetOwner(user);acl.SetAccessRuleProtection(true,false);
  foreach(var sid in new SecurityIdentifier[]{user,SystemSid})
   acl.AddAccessRule(new FileSystemAccessRule(sid,FileSystemRights.FullControl,InheritanceFlags.ContainerInherit|InheritanceFlags.ObjectInherit,PropagationFlags.None,AccessControlType.Allow));
  return acl;
 }
 static void CheckAcl(FileSystemSecurity acl,bool directory){
  var user=User();
  if(!acl.GetOwner(typeof(SecurityIdentifier)).Equals(user))throw new IOException("OWNER_REFUSED");
  if(!acl.AreAccessRulesProtected)throw new IOException("ACL_INHERITANCE_REFUSED");
  bool u=false,s=false;
  foreach(FileSystemAccessRule rule in acl.GetAccessRules(true,true,typeof(SecurityIdentifier))){
   if(rule.AccessControlType!=AccessControlType.Allow)throw new IOException("ACL_RULE_REFUSED");
   var sid=(SecurityIdentifier)rule.IdentityReference;
   if(!sid.Equals(user)&&!sid.Equals(SystemSid))throw new IOException("ACL_PRINCIPAL_REFUSED");
   bool full=(rule.FileSystemRights&FileSystemRights.FullControl)==FileSystemRights.FullControl;
   if(full&&sid.Equals(user))u=true;if(full&&sid.Equals(SystemSid))s=true;
  }
  if(!u||!s)throw new IOException("ACL_RIGHTS_REFUSED");
 }
 static string PinBase(string baseDir,List<SafeFileHandle> pins){
  if(String.IsNullOrEmpty(baseDir)||baseDir.Length>1000||baseDir.Length<3||baseDir[1]!=':'||baseDir[2]!='\\')throw new IOException("BASE_INVALID");
  if(!String.Equals(Normalize(Path.GetFullPath(baseDir)),Normalize(baseDir),StringComparison.OrdinalIgnoreCase))throw new IOException("BASE_NOT_CANONICAL");
  string root=Path.GetPathRoot(baseDir);
  var drive=new DriveInfo(root);
  if(drive.DriveType!=DriveType.Fixed||!String.Equals(drive.DriveFormat,"NTFS",StringComparison.OrdinalIgnoreCase))throw new IOException("VOLUME_UNSUPPORTED");
  string p=root;
  pins.Add(Open(p,true,0x81,3,3));
  foreach(string part in baseDir.Substring(root.Length).Split(new char[]{'\\'},StringSplitOptions.RemoveEmptyEntries)){
   p=Path.Combine(p,part);pins.Add(Open(p,true,0x81,3,3));
  }
  string dir=Path.Combine(p,"notepad-receipts");
  if(!Directory.Exists(dir))Directory.CreateDirectory(dir,PrivateAcl());
  pins.Add(Open(dir,true,0x81,3,3));
  CheckAcl(Directory.GetAccessControl(dir),true);
  return dir;
 }
 static byte[] Read(string p){
  SafeFileHandle h;
  try{h=Open(p,false,0x80000000,0,3);}
  catch(Win32Exception e){if(e.NativeErrorCode==2)return null;throw;}
  using(h)using(var stream=new FileStream(h,FileAccess.Read)){
   CheckAcl(stream.GetAccessControl(),false);
   if(stream.Length>Limit)throw new IOException("RECEIPT_TOO_LARGE");
   byte[] bytes=new byte[(int)stream.Length];int at=0;
   while(at<bytes.Length){int got=stream.Read(bytes,at,bytes.Length-at);if(got==0)throw new IOException("SHORT_READ");at+=got;}
   return bytes;
  }
 }
 static bool Equal(byte[] a,byte[] b){
  if(a==null||b==null)return a==b;
  if(a.Length!=b.Length)return false;
  for(int i=0;i<a.Length;i++)if(a[i]!=b[i])return false;
  return true;
 }
 static byte[] Decode(string s){
  if(s==null||s.Length>22000)throw new IOException("INPUT_TOO_LARGE");
  byte[] b=Convert.FromBase64String(s);
  if(b.Length>Limit)throw new IOException("INPUT_TOO_LARGE");
  return b;
 }
 static int Run(){
  string op=Console.ReadLine();
  string baseDir=Encoding.UTF8.GetString(Decode(Console.ReadLine()));
  string id=Console.ReadLine();Guid guid;
  if(!Guid.TryParseExact(id,"D",out guid)||id.Length!=36)throw new IOException("ID_INVALID");
  id=guid.ToString("D");
  if(op!="read"&&op!="cas")throw new IOException("OP_INVALID");
  byte[] expected=null,next=null;
  if(op=="cas"){
   string e=Console.ReadLine();expected=e=="-"?null:Decode(e);
   next=Decode(Console.ReadLine());
   if(next.Length==0)throw new IOException("INPUT_EMPTY");
  }
  var pins=new List<SafeFileHandle>();
  try{
   string dir=PinBase(baseDir,pins),target=Path.Combine(dir,id+".json");
   SafeFileHandle lockHandle;
   try{lockHandle=Open(Path.Combine(dir,id+".lock"),false,0xC0000000,0,4);}
   catch(Win32Exception e){if(e.NativeErrorCode==32){Console.WriteLine("BUSY");return 0;}throw;}
   using(lockHandle)using(var gate=new FileStream(lockHandle,FileAccess.ReadWrite)){
    CheckAcl(gate.GetAccessControl(),false);
    byte[] old=Read(target);
    if(op=="read"){Console.WriteLine(old==null?"MISSING":"DATA "+Convert.ToBase64String(old));return 0;}
    if(!Equal(old,expected)){Console.WriteLine("CONFLICT");return 0;}
    string temp=Path.Combine(dir,id+"."+Guid.NewGuid().ToString("N")+".tmp");
    bool created=false,moved=false;
    try{
     using(var h=Open(temp,false,0xC0000000,0,1)){
      created=true;
      using(var stream=new FileStream(h,FileAccess.Write)){
       CheckAcl(stream.GetAccessControl(),false);stream.Write(next,0,next.Length);stream.Flush(true);
      }
     }
     if(!MoveFileExW(temp,target,8u|(old!=null?1u:0u)))throw new Win32Exception(Marshal.GetLastWin32Error());
     moved=true;
     if(!Equal(Read(target),next))throw new IOException("READBACK_MISMATCH");
     Console.WriteLine("OK");return 0;
    }finally{if(created&&!moved)File.Delete(temp);}
   }
  }finally{for(int i=pins.Count-1;i>=0;i--)pins[i].Dispose();}
 }
 public static int Main(){
  try{return Run();}
  catch(Win32Exception e){Console.Error.WriteLine("WIN32_"+e.NativeErrorCode);return 2;}
  catch(Exception e){
   string m=e.Message;
   Console.Error.WriteLine(System.Text.RegularExpressions.Regex.IsMatch(m,@"^[A-Z0-9_]{3,80}$")?m:"NATIVE_"+e.GetType().Name.ToUpperInvariant());return 2;
  }
 }
}
