import { useEffect, useRef, useState } from 'react';
import { LuArrowRight, LuArrowUpRight, LuArrowDown, LuChevronLeft, LuChevronRight, LuMenu, LuX, LuPlus, LuSprout, LuCloudSun, LuScanLine, LuChartNoAxesCombined, LuAudioLines, LuRadio, LuCalendarDays, LuScanText } from 'react-icons/lu';
import Brand from './Brand';
import { Preferences } from './Interface';
import field from '../assets/image/farm-fields.webp';
import './Landing.css';

const links = ['home','features','how','faq'];
const icons = [LuSprout, LuScanLine, LuCloudSun, LuChartNoAxesCombined, LuRadio, LuScanText, LuCalendarDays, LuAudioLines];
const copy = {
    en:{
        nav:['Home','Features','How it works','FAQ'], menu:'Menu', skip:'Skip to content', login:'Sign in', start:'Get started',
        slides:[
            ['AI-powered farming','Farm smarter.', 'Grow better.', 'Choose crops for your soil, spot signs of disease and plan your season with local weather and market prices.'],
            ['Field monitoring','Know your soil.', 'Plan your crop.', 'Review sensor trends, scan a Soil Health Card or enter your own readings to compare crops for the season.']
        ],
        previous:'Previous slide', next:'Next slide', tools:'Tools for your farm', more:'All tools', fewer:'Show fewer',
        items:[
            ['Crop recommendation','Find crops that suit your soil and season.','Enter soil nutrients, pH, temperature and rainfall. Review the suggested crops, estimated yields and fertilizer guidance before deciding what to plant.'],
            ['Crop health','Inspect an affected leaf with a photo.','Select your crop and take a clear close-up. Supported crops offer image screening. Other crops have guided checklists. Confirm suspected problems with a local expert.'],
            ['Weather forecast','See five days of local weather.','Choose a city and check temperature, humidity and wind. Forecast times and the source are shown alongside the readings.'],
            ['Mandi prices & profit','Compare prices, expenses and returns.','After a recommendation, look up market prices by location. Review the market, variety, date and unit before estimating income and costs.'],
            ['Sensor monitoring','Explore soil readings over time.','Choose a time range and compare available readings from the shared sensor feed. Check timestamps before using readings for your own field.'],
            ['Soil Health Card','Review values from a photo or PDF.','Scan the card on your device. Check the extracted numbers and units, then confirm which values to use in your recommendation.'],
            ['Sowing planner','Check weather risks around sowing.','After choosing crops, set your district, intended date and irrigation availability. Check the available forecast window before making a sowing decision.'],
            ['Voice assistant','Ask farming questions in your language.','Ask about crops, soil and irrigation by typing or speaking. Try “Which soil readings do I need?” Speech and available voices depend on your device.'],
        ],
        steps:[['Enter field details','Start with your soil test, a Soil Health Card or relevant sensor readings.'],['Compare crops','Review the recommendations alongside yield estimates and fertilizer guidance.'],['Plan your season','Check sowing weather, market prices and costs before choosing a crop.']],
        faqTitle:'Common questions', faqs:[
            ['Do I need a sensor?', 'No. You can enter field values by hand or scan your Soil Health Card and review the results.'],
            ['Can I use BhoomiSense in Hindi?', 'Yes. Choose हिन्दी in the language menu. The assistant also supports regional languages, with voice options depending on your browser.'],
            ['Are the recommendations guaranteed?', 'No. The model estimates crop suitability from the values you provide. Local field conditions, market prices and actual yields can vary.'],
        ], close:'Close',top:'Back to top', ready:'Plan your next crop', register:'Create account',
    },
    hi:{
        nav:['होम','सुविधाएँ','कैसे काम करता है','सवाल'], menu:'मेन्यू', skip:'मुख्य भाग पर जाएँ', login:'साइन इन', start:'शुरू करें',
        slides:[
            ['खेती में एआई का साथ','बेहतर फैसले।','बेहतर खेती।','मिट्टी के अनुसार फसल चुनें, रोग के संकेत पहचानें और मौसम व मंडी भाव देखकर योजना बनाएँ।'],
            ['खेत की निगरानी','मिट्टी को जानें।','फसल चुनें।','सेंसर के आँकड़े देखें, मृदा स्वास्थ्य कार्ड स्कैन करें या खुद जानकारी भरकर फसलें तुलना करें।']
        ],
        previous:'पिछली स्लाइड', next:'अगली स्लाइड', tools:'आपकी खेती के साधन', more:'सभी देखें', fewer:'कम देखें',
        items:[
            ['फसल की सिफारिश','मिट्टी और मौसम के लिए फसल चुनें।','मिट्टी के पोषक तत्व, पीएच, तापमान और बारिश भरें। फसल, अनुमानित उपज और खाद की सलाह देखें।'],
            ['फसल स्वास्थ्य','पत्ती की तस्वीर से लक्षण जाँचें।','फसल चुनें और पत्ती का साफ़ फोटो लें। कुछ फसलों के लिए फोटो जाँच और बाकी के लिए लक्षण सूची उपलब्ध है। स्थानीय विशेषज्ञ से पुष्टि करें।'],
            ['मौसम का पूर्वानुमान','पाँच दिन का स्थानीय मौसम देखें।','शहर चुनकर तापमान, नमी और हवा देखें। समय और स्रोत भी जाँचें।'],
            ['मंडी भाव और लाभ','कीमत, लागत और लाभ की तुलना करें।','सिफारिश के बाद मंडी, किस्म, तारीख और इकाई देखकर भाव चुनें। आय और खर्च का अनुमान बनाएँ।'],
            ['सेंसर निगरानी','मिट्टी के आँकड़े देखें।','साझा सेंसर के आँकड़े इस्तेमाल करने से पहले समय और अपने खेत से संबंध जाँचें।'],
            ['मृदा स्वास्थ्य कार्ड','फोटो या पीडीएफ से मान जाँचें।','अपने डिवाइस पर स्कैन करें। सिफारिश के लिए मान और इकाइयों की पुष्टि करें।'],
            ['बुवाई योजना','बुवाई के समय मौसम के जोखिम देखें।','जिला, बुवाई की तारीख और सिंचाई की उपलब्धता चुनें। उपलब्ध पूर्वानुमान जाँचें।'],
            ['आवाज़ से सहायता','अपनी भाषा में खेती के सवाल पूछें।','लिखकर या बोलकर पूछें। जैसे “मिट्टी की कौन सी जाँच कराऊँ?” आवाज़ की सुविधा आपके डिवाइस पर निर्भर है।'],
        ],
        steps:[['खेत का विवरण भरें','मिट्टी की जाँच, कार्ड या सेंसर से शुरुआत करें।'],['फसलों की तुलना करें','सिफारिश, उपज और खाद की सलाह देखें।'],['योजना बनाएँ','बुवाई का मौसम, भाव और खर्च जाँचें।']],
        faqTitle:'आम सवाल',faqs:[
            ['क्या सेंसर ज़रूरी है?', 'नहीं। आप मान खुद भर सकते हैं या मृदा स्वास्थ्य कार्ड स्कैन कर सकते हैं।'],
            ['क्या मैं हिन्दी में उपयोग कर सकता हूँ?', 'हाँ। भाषा मेन्यू में हिन्दी चुनें। सहायक क्षेत्रीय भाषाओं में भी उपलब्ध है।'],
            ['क्या सिफारिश की गारंटी है?', 'नहीं। मॉडल आपके दिए मानों से अनुमान लगाता है। खेत की स्थिति, भाव और उपज बदल सकते हैं।'],
        ],close:'बंद करें',top:'ऊपर जाएँ', ready:'अपनी अगली फसल की योजना बनाएँ', register:'खाता बनाएँ',
    },
};

const previewSteps = {
    en: [
        ['Soil & weather','Crop matches','Season plan'], ['Crop & photo','Leaf check','Next steps'],
        ['City','Local forecast','5 days'], ['Market price','Farm costs','Profit & ROI'],
        ['ESP32','Readings','Trends'], ['Photo or PDF','Check units','Confirm'],
        ['District & date','Irrigation','Weather risks'], ['Ask','Review','Listen'],
    ],
    hi: [
        ['मिट्टी व मौसम','फसल सुझाव','योजना'], ['फसल व फोटो','जाँच','अगले कदम'],
        ['शहर','मौसम','5 दिन'], ['मंडी भाव','खर्च','लाभ'],
        ['ESP32','रीडिंग','रुझान'], ['फोटो या PDF','इकाई जाँचें','पुष्टि करें'],
        ['जिला व तारीख','सिंचाई','मौसम जोखिम'], ['पूछें','जाँचें','सुनें'],
    ],
};

function ToolPreview({ index, t, language, onClose }) {
    const ref = useRef(null);
    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    const Icon = icons[index];
    return <dialog className="tool-dialog panel" ref={ref} aria-labelledby="tool-title" onCancel={onClose}>
        <button type="button" className="icon-button" aria-label={t.close} onClick={onClose}><LuX /></button>
        <Icon size={32} aria-hidden="true" />
        <h2 id="tool-title">{t.items[index][0]}</h2>
        <ol className="tool-steps">
            {previewSteps[language][index].map((step,i) =>
                <li key={step}>{i > 0 && <LuArrowRight aria-hidden="true" />}{step}</li>)}
        </ol>
        <p>{t.items[index][2]}</p>
        <a href="#register" className="primary-button">{t.start} <LuArrowRight /></a>
    </dialog>;
}

export default function Landing({ language, ...preferences }) {
    const [slide,setSlide] = useState(0);
    const [expanded,setExpanded] = useState(false);
    const [menu,setMenu] = useState(false);
    const [tool,setTool] = useState(null);
    const [active,setActive] = useState('home');
    const menuTrigger = useRef(null);
    const t = copy[language];
    const [kicker,first,second,description] = t.slides[slide];

    useEffect(() => {
        const initial = location.hash.slice(1);
        if (links.includes(initial)) document.getElementById(initial)?.scrollIntoView({behavior:'instant'});
        const observer = new IntersectionObserver(entries => {
            for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
        }, { rootMargin:'-85px 0px -35% 0px' });
        links.forEach(id => observer.observe(document.getElementById(id)));
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (menu) document.querySelector('#public-links a')?.focus();
    }, [menu]);

    return <div className="public-site" onKeyDown={e => {
        if(e.key==='Escape' && menu) {
            setMenu(false);
            menuTrigger.current?.focus();
        }
    }}>
        <a href="#home" className="skip-main">{t.skip}</a>
        <header className="public-bar">
            <div className="public-width">
                <a href="#home" onClick={() => setMenu(false)}><Brand /></a>
                <nav className={menu ? 'public-links is-open' : 'public-links'} aria-label={t.menu} id="public-links">
                    {links.map((id,i) => <a href={'#'+id} key={id} aria-current={id===active?'location':undefined}
                        onClick={() => {setMenu(false); setActive(id);}}>{t.nav[i]}</a>)}
                </nav>
                <div className="public-actions">
                    <Preferences language={language} {...preferences} />
                    <a className="public-login" href="#signin">{t.login}</a>
                    <a className="primary-button" href="#register">{t.start} <LuArrowUpRight size={17}/></a>
                    <button ref={menuTrigger} className="icon-button public-menu" aria-controls="public-links" aria-expanded={menu} aria-label={t.menu} onClick={() => setMenu(!menu)}>
                        {menu ? <LuX /> : <LuMenu />}
                    </button>
                </div>
            </div>
        </header>
        <main>
            <section id="home" tabIndex="-1" className="field-story">
                {slide === 0 ? <img alt="" fetchPriority="high" className="story-img" width="2000" height="786" sizes="100vw"
                    srcSet="/sunrise-960.webp 960w, /sunrise-1600.webp 1600w, /sunrise-2000.webp 2000w" src="/sunrise-1600.webp" />
                    : <img alt="" className="story-img story-field" src={field} />}
                <div className="public-width story-body">
                    <div className="story-copy" key={slide} aria-live="polite">
                        <p className="eyebrow"><LuSprout size={19} />{kicker}</p>
                        <h1>{first}<em>{second}</em></h1>
                        <p>{description}</p>
                    </div>
                    <div className="story-links">
                        <a className="primary-button" href="#register">{t.start}<LuArrowRight size={19} /></a>
                        <a href="#how">{t.nav[2]} <LuArrowDown size={17} /></a>
                    </div>
                    <div className="story-controls">
                        <span aria-hidden="true">0{slide+1}<i className={slide ? 'next' : ''}/>02</span>
                        <button aria-label={t.previous} onClick={() => setSlide(slide ? 0 : 1)}><LuChevronLeft/></button>
                        <button aria-label={t.next} onClick={() => setSlide(slide ? 0 : 1)}><LuChevronRight/></button>
                    </div>
                </div>
            </section>
            <section id="features" className="public-width tool-gallery">
                <div className="tool-title">
                    <h2>{t.tools}</h2>
                    <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? t.fewer : t.more}<LuArrowRight size={17}/></button>
                </div>
                <div className="tool-grid">
                    {t.items.slice(0,expanded?8:4).map(([title,body],i) => {
                        const Icon = icons[i];
                        return <button className="tool-tile" key={i} onClick={() => setTool(i)} aria-haspopup="dialog">
                            {i<4 ? <span aria-hidden="true" className={'tool-art art-'+i} /> : <Icon size={36}/>}
                            <span className="tool-open"><LuArrowUpRight /></span>
                            <strong>{title}</strong><span>{body}</span>
                        </button>;
                    })}
                </div>
            </section>
            <section id="how" className="public-width how-section">
                <img src="/fields-720.webp" loading="lazy" fetchPriority="low" width="720" height="480" alt="" />
                <div><h2>{t.nav[2]}</h2>
                    <ol>{t.steps.map(([title,body],i)=><li key={i}><span>0{i+1}</span><div><h3>{title}</h3><p>{body}</p></div></li>)}</ol>
                    <a className="primary-button" href="#register">{t.register}<LuArrowRight /></a>
                </div>
            </section>
            <section id="faq" className="public-width common-questions">
                <h2>{t.faqTitle}</h2>
                <div>{t.faqs.map(([q,a])=><details key={q}><summary>{q}<LuPlus /></summary><p>{a}</p></details>)}</div>
            </section>
        </main>
        <footer><div className="public-width"><a href="#home"><Brand /></a>
            <p>{t.ready}</p><a href="#signin">{t.login}</a><a href="#register">{t.register}<LuArrowUpRight /></a>
        </div></footer>
        {tool !== null && <ToolPreview index={tool} t={t} language={language} onClose={()=>setTool(null)}/>}
    </div>;
}
