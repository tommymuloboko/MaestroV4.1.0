using System;
using System.IO;
using System.Security.Cryptography;
using System.ServiceProcess;
using System.Windows.Forms;
using System.Reflection;

class ChawamaChartUpdate {
    const string Title="Maestro | Surya Chawama tank registration";
    const string Old="07B06E78DBE28DD01D6548D4EE3C20F55708F609EACEA5B83EADBD729B3C9E91";
    static string Hash(string path) {
        using(var stream=File.OpenRead(path))
        using(var sha=SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","");
    }
    static void RequireStopped() {
        using(var service=new ServiceController("SuryaChawama")) {
            if(service.Status!=ServiceControllerStatus.Stopped)
                throw new Exception("The SuryaChawama service must be stopped during approved maintenance. No automatic stop will be attempted.");
        }
    }
    static string ReplaceModule(string file,Action verify) {
        if(Hash(file)!=Old) throw new Exception("The installed module differs from the expected Chawama version. Check whether it has already been updated.");
        var id=Guid.NewGuid().ToString("N");
        var tmp=file+"."+id+".tmp";
        var backup=file+"."+id+".bak";
        using(var data=Assembly.GetExecutingAssembly().GetManifestResourceStream("calibration"))
        using(var output=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write))data.CopyTo(output);
        var expected=Hash(tmp);
        verify();
        if(Hash(file)!=Old)throw new Exception("Module changed during staging. No replacement attempted.");
        File.Replace(tmp,file,backup);
        if(Hash(file)!=expected || Hash(backup)!=Old)throw new Exception("File verification failed. Keep the service stopped and review "+backup);
        return backup;
    }
    [STAThread]
    static int Main(string[] args) {
        bool test=args.Length==1 && args[0]=="--self-test";
        try {
            if(test){
                var folder=Path.Combine(Path.GetTempPath(),"MaestroChart-"+Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(folder);
                var sample=Path.Combine(folder,"calibration.cjs");
                File.Copy(@"release\chawama-stage\patch\access\calibration.cjs",sample);
                var previous=ReplaceModule(sample,delegate{});
                if(Hash(sample)!=Hash(@"server\access\calibration.cjs")||Hash(previous)!=Old)return 2;
                try{ReplaceModule(sample,delegate{});return 3;}catch(Exception e){if(!e.Message.StartsWith("The installed module"))throw;}
                File.Delete(previous);
                File.Delete(sample);
                Directory.Delete(folder);
                return 0;
            }
            string target=@"C:\Users\HP\Desktop\maestro-chawama\access\calibration.cjs";
            RequireStopped();
            if(MessageBox.Show("Replace only this server module and save the original beside it?\n\n"+target+"\n\nThis tool leaves the service stopped. No tank data is written.",Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return 0;
            var saved=ReplaceModule(target,RequireStopped);
            MessageBox.Show("Calibration module updated and verified.\nPrevious module saved at "+saved+"\n\nThe service is still stopped.",Title);
            return 0;
        }catch(Exception ex){
            if(!test)MessageBox.Show(ex.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}
