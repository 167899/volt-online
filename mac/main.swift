import Cocoa
import WebKit
import CoreBluetooth
class Monitor:NSObject,NSApplicationDelegate,WKScriptMessageHandler,CBCentralManagerDelegate,CBPeripheralDelegate{
 let window=NSWindow(contentRect:NSMakeRect(0,0,840,560),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
 var web:WKWebView!,central:CBCentralManager?,device:CBPeripheral?,writer:CBCharacteristic?
 var found=[String:CBPeripheral]()
 let uploader=Uploader()
 let service=CBUUID(string:"FFE0"),char=CBUUID(string:"FFE1")
 func applicationDidFinishLaunching(_ n:Notification){
 if let url=Bundle.main.url(forResource:"AppIcon",withExtension:"png"),let icon=NSImage(contentsOf:url){NSApp.applicationIconImage=icon}
 setupTray()
 window.isReleasedWhenClosed=false
 let config=WKWebViewConfiguration()
 if let json=UserDefaults.standard.string(forKey:"voltInv"),let encoded=try? JSONEncoder().encode(json){
 let src="globalThis.voltInv=JSON.parse("+String(decoding:encoded,as:UTF8.self)+")"
 config.userContentController.addUserScript(WKUserScript(source:src,injectionTime:.atDocumentStart,forMainFrameOnly:true))
 }
 let savedSkin=UserDefaults.standard.integer(forKey:"voltSkin")
 config.userContentController.addUserScript(WKUserScript(source:"globalThis.voltSkin=\(savedSkin)",injectionTime:.atDocumentStart,forMainFrameOnly:true))
 config.userContentController.add(self,name:"ble")
 web=WKWebView(frame:.zero,configuration:config)
 window.contentView=web
 window.contentAspectRatio=NSSize(width:3,height:2)
 window.contentMinSize=NSSize(width:600,height:400)
 window.title="VOLT   /   JK BMS"
 window.center()
 window.makeKeyAndOrderFront(nil)
 NSApp.activate(ignoringOtherApps:true)
 let file=Bundle.main.url(forResource:"index",withExtension:"html")!
 web.loadFileURL(file,allowingReadAccessTo:file)
 }
 var tray:NSStatusItem!
 let chargeLine=NSMenuItem(),powerLine=NSMenuItem()
 var lastSOC:Int?
 var lastUpdate=Date.distantPast
 func setupTray(){
 tray=NSStatusBar.system.statusItem(withLength:44)
 let menu=NSMenu()
 menu.addItem(chargeLine)
 menu.addItem(powerLine)
 menu.addItem(.separator())
 for (label,action) in [("Открыть VOLT",#selector(showStation)),("Завершить VOLT",#selector(quitStation))]{
 let item=NSMenuItem(title:label,action:action,keyEquivalent:"")
 item.target=self
 menu.addItem(item)
 }
 tray.menu=menu
 updateTray(nil)
 Timer.scheduledTimer(withTimeInterval:1,repeats:true){[weak self] _ in
 guard let self=self,self.lastSOC != nil,Date().timeIntervalSince(self.lastUpdate)>8 else{return}
 self.updateTray(nil)
 }
 }
 @objc func showStation(){
 NSApp.activate(ignoringOtherApps:true)
 window.deminiaturize(nil)
 window.makeKeyAndOrderFront(nil)
 }
 @objc func quitStation(){NSApp.terminate(nil)}
 func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool{showStation();return true}
 func updateTray(_ soc:Int?,_ watts:Double=0){
 guard let button=tray?.button else{return}
 if let s=soc{
 lastUpdate=Date()
 chargeLine.title="VOLT  ·  \(s)%"
 powerLine.title=abs(watts)<1 ? "Покой" : (watts>0 ? "Заряд  " : "Разряд  ")+String(format:"%.1f Вт",abs(watts))
 }else{
 chargeLine.title="VOLT  ·  нет данных"
 powerLine.title="Подключите JK BMS"
 }
 button.toolTip=chargeLine.title+"  ·  "+powerLine.title
 button.setAccessibilityLabel(button.toolTip)
 if lastSOC==soc && button.image != nil{return}
 lastSOC=soc
 let icon=NSImage(size:NSSize(width:42,height:22),flipped:false){ _ in
 let ink:NSColor
 switch soc {
 case nil: ink = .lightGray
 case .some(0..<10): ink = .systemRed
 case .some(10..<20): ink = .systemOrange
 default: ink=NSColor(srgbRed:0.08,green:0.95,blue:0.83,alpha:1)
 }
 let disk=NSBezierPath(roundedRect:NSRect(x:0,y:0,width:42,height:22),xRadius:10,yRadius:10)
 NSColor(srgbRed:0.02,green:0.08,blue:0.13,alpha:0.96).setFill();disk.fill()
 func gauge(_ fraction:Double,_ color:NSColor){
 let path=NSBezierPath()
 for j in 0...160{
 let angle=(220.0-260.0*fraction*Double(j)/160.0)*Double.pi/180.0
 let pt=NSPoint(x:21+19*cos(angle),y:10.2+10.3*sin(angle))
 if j==0{path.move(to:pt)}else{path.line(to:pt)}
 }
 color.setStroke();path.lineWidth=1.8;path.lineCapStyle = .round;path.stroke()
 }
 gauge(1,NSColor.white.withAlphaComponent(0.22))
 if let n=soc,n>0{gauge(Double(n)/100,ink)}
 func label(_ string:String,_ font:NSFont,_ y:CGFloat,_ width:CGFloat,_ tilt:Bool){
 let text=string as NSString
 var attrs:[NSAttributedString.Key:Any]=[.font:font,.foregroundColor:NSColor.white]
 if tilt{attrs[.obliqueness]=0.22}
 let size=text.size(withAttributes:attrs)
 let ratio=min(1,width/size.width)
 NSGraphicsContext.saveGraphicsState()
 let transform=NSAffineTransform()
 transform.translateX(by:21-(tilt ? 0.7:0),yBy:y)
 transform.scaleX(by:ratio,yBy:ratio)
 transform.concat()
 text.draw(at:NSPoint(x:-size.width/2,y:-size.height/2),withAttributes:attrs)
 NSGraphicsContext.restoreGraphicsState()
 }
 label(soc.map{"\($0)%"} ?? "–",NSFont.monospacedDigitSystemFont(ofSize:11.5,weight:.bold),13,30,false)
 label("VOLT",NSFont.systemFont(ofSize:7.5,weight:.black),4,24,true)
 return true
 }
 icon.isTemplate=false;button.image=icon
 }
 func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{false}
 func emit(_ type:String,_ value:Any){
 let data=try! JSONSerialization.data(withJSONObject:[type,value])
 web.evaluateJavaScript("receive(..."+String(decoding:data,as:UTF8.self)+")")
 }
 var signalTimer:Timer?
 func peripheral(_ p:CBPeripheral,didReadRSSI RSSI:NSNumber,error:Error?){
 guard p === device else{return}
 let n=RSSI.intValue
 emit("signal",error == nil && (-127 ... -1).contains(n) ? n : 0)
 }
 func stop(){
 updateTray(nil)
 signalTimer?.invalidate();signalTimer=nil
 if central?.state == .poweredOn {central?.stopScan();if let p=device{central?.cancelPeripheralConnection(p)}}
 device=nil;writer=nil
 }
 func userContentController(_ c:WKUserContentController,didReceive m:WKScriptMessage){
 if let live=m.body as? [String:String],let json=live["snapshot"]{
 if device?.state == .connected{uploader?.offer(json)}
 return
 }
 if let settings=m.body as? [String:String],let json=settings["inverter"],json.count<256,let _=try? JSONDecoder().decode([String:Double].self,from:Data(json.utf8)){
 UserDefaults.standard.set(json,forKey:"voltInv");return
 }
 if let prefs=m.body as? [String:NSNumber],let skin=prefs["skin"]?.intValue,(0...3).contains(skin){
 UserDefaults.standard.set(skin,forKey:"voltSkin");return
 }
 if let d=m.body as? [String:NSNumber],let s=d["soc"]?.intValue,let w=d["power"]?.doubleValue,(0...100).contains(s),device?.state == .connected{
 updateTray(s,w);return
 }
 guard let s=m.body as? String else{return}
 stop()
 if s=="scan"{found.removeAll();if let b=central{centralManagerDidUpdateState(b)}else{central=CBCentralManager(delegate:self,queue:nil)}}
 else if let p=found[s],central?.state == .poweredOn{device=p;p.delegate=self;central?.connect(p)}
 }
 func centralManagerDidUpdateState(_ b:CBCentralManager){
 if b.state == .poweredOn { b.scanForPeripherals(withServices:nil);emit("msg","Поиск JK BMS…") }
 else {emit("error",b.state == .unauthorized ? "Разреши Bluetooth для VOLT в настройках macOS" : "Bluetooth недоступен. Проверь настройки Mac.")}
 }
 func centralManager(_ b:CBCentralManager,didDiscover p:CBPeripheral,advertisementData ad:[String:Any],rssi:NSNumber){
 let name=ad[CBAdvertisementDataLocalNameKey] as? String ?? p.name ?? "Без имени"
 guard (ad[CBAdvertisementDataServiceUUIDsKey] as? [CBUUID])?.contains(service)==true || name.uppercased().contains("JK") || name.uppercased().contains("BMS") else{return}
 let id=p.identifier.uuidString
 found[id]=p;emit("found",[id,name,String(rssi.intValue)])
 }
 func centralManager(_ b:CBCentralManager,didConnect p:CBPeripheral){if p === device{p.discoverServices([service])
 signalTimer?.invalidate()
 signalTimer=Timer.scheduledTimer(withTimeInterval:2,repeats:true){[weak p] timer in
 guard let p=p,p.state == .connected else{timer.invalidate();return}
 p.readRSSI()
 }
 p.readRSSI()}}
 func centralManager(_ b:CBCentralManager,didFailToConnect p:CBPeripheral,error:Error?){if p === device{emit("error","Ошибка подключения")}}
 func centralManager(_ b:CBCentralManager,didDisconnectPeripheral p:CBPeripheral,error:Error?){if p === device{emit("error","Связь потеряна")}}
 func peripheral(_ p:CBPeripheral,didDiscoverServices error:Error?){
 guard p === device else{return}
 guard let s=p.services?.first(where:{$0.uuid==service}) else{emit("error","Сервис FFE0 не найден");return}
 p.discoverCharacteristics([char],for:s)
 }
 func peripheral(_ p:CBPeripheral,didDiscoverCharacteristicsFor s:CBService,error:Error?){
 guard p === device else{return}
 let list=s.characteristics ?? []
 writer=list.first{$0.properties.contains(.writeWithoutResponse) || $0.properties.contains(.write)}
 guard let r=list.first(where:{$0.properties.contains(.notify)}),writer != nil else{emit("error","Нет канала FFE1");return}
 p.setNotifyValue(true,for:r)
 }
 func peripheral(_ p:CBPeripheral,didUpdateNotificationStateFor c:CBCharacteristic,error:Error?){
 guard p === device,let w=writer else{return}
 guard c.isNotifying else{emit("error","Нет подписки на данные");return}
 for cmd:UInt8 in [0x97,0x96]{
 DispatchQueue.main.asyncAfter(deadline:.now()+(cmd==0x97 ? 0.0:1.0)){
 guard p === self.device else{return}
 var a:[UInt8]=[170,85,144,235,cmd]+Array(repeating:0,count:14)
 a.append(a.reduce(0,&+))
 p.writeValue(Data(a),for:w,type:w.properties.contains(.writeWithoutResponse) ? .withoutResponse:.withResponse)
 }}
 }
 func peripheral(_ p:CBPeripheral,didUpdateValueFor c:CBCharacteristic,error:Error?){
 if p === device,let d=c.value{emit("bytes",Array(d))}
 }
}
let app=NSApplication.shared, monitor=Monitor()
app.setActivationPolicy(.regular)
app.delegate=monitor
app.run()
