using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;

class StationStage {
    static Stream Resource(string name) {
        return Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
    }
    static void Check(string root) {
        using(var input = new StreamReader(Resource("manifest")))
        using(var sha = SHA256.Create()) {
            string line;
            while((line = input.ReadLine()) != null) {
                string file = line.Substring(65);
                using(var source = File.OpenRead(Path.Combine(root,file))) {
                    string actual = BitConverter.ToString(sha.ComputeHash(source)).Replace("-","");
                    if(actual != line.Substring(0,64))
                        throw new Exception("Different file: " + file + ". Please request a new review.");
                }
            }
        }
        if(Directory.Exists(Path.Combine(root,"access")))
            throw new Exception("An access module is already present. Review the existing installation.");
    }
    [STAThread]
    static int Main(string[] args) {
        const string title="Maestro | Chawama update review";
        string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        bool test = args.Length==2;
        string root = test ? args[0] : Path.Combine(desktop,"maestro-chawama");
        try {
            if(!test && MessageBox.Show("Check ten files in "+root+" and extract a test patch to a new desktop folder?\n\nThis does not install or activate the update. No service or database changes.",title,MessageBoxButtons.OKCancel)!=DialogResult.OK)return 0;
            Check(root);
            string output=Path.Combine(test ? args[1] : desktop,"Maestro-Review-"+Guid.NewGuid().ToString("N").Substring(0,12));
            using(var patch=new ZipArchive(Resource("patch"),ZipArchiveMode.Read))
                patch.ExtractToDirectory(output);
            if(test) Console.WriteLine(output);
            else MessageBox.Show("10 files matched. Review folder created at\n"+output+"\n\nFor isolated testing only. Leave the running server unchanged.",title);
            return 0;
        } catch(Exception ex) {
            if(test) Console.Error.WriteLine(ex.Message);
            else MessageBox.Show("Staging stopped. "+ex.Message+"\nThe station service was not changed.",title);
            return 1;
        }
    }
}
