// 用户帮助手册界面


function AboutUs() {
  return (
    <>
      <div className="about-us">
        <AboutUsSection />
      </div>
    </>
  );
}

function AboutUsSection(){
  return(
     <>
      <div className="about-us-item" style={{display:"flex",width:"55%",margin: "50px auto 0px auto"}}>
        <div style={{color: '#1F2329',height:"40px", width:"15%",fontSize: 24, fontFamily: 'PingFang SC', fontWeight: '600',borderLeft:"5px solid #A64021"}}>团队介绍</div>
        <div style={{backgroundColor:"white",border:"1px solid white",width:"80%",borderRadius:"12px",margin:"20px",padding:"10px 15px"}}>
          暂无内容
        </div>
      </div>
    </>
  )
}


export default AboutUs;